/**
 * @module
 * Core Tora framework class. Import `Tora` to create an application instance.
 */

import type {
  Context,
  CookieOptions,
  ErrorHandler,
  Handler,
  HttpError,
  Middleware,
  Next,
  RouteMatch,
  RouteTree,
  TreeNode,
} from './types.ts'

const HTTP_METHODS = new Set(['get', 'post', 'put', 'delete', 'head', 'patch'])

class RadixNode implements TreeNode {
  children = new Map<string, RadixNode>()
  paramChild: RadixNode | null = null
  paramName: string | null = null
  handlers: Record<string, RouteMatch> = {}
}

function normalizePath(pathname: string): string {
  return pathname.replace(/\/+/g, '/').replace(/(.+)\/$/, '$1') || '/'
}

function parseCookieHeader(header: string): Record<string, string> {
  const cookies = Object.create(null) as Record<string, string>
  for (const chunk of header.split(';')) {
    const eq = chunk.indexOf('=')
    if (eq === -1) continue
    const key = chunk.slice(0, eq).trim()
    try {
      cookies[key] = decodeURIComponent(chunk.slice(eq + 1).trim())
    } catch {
      // skip malformed cookie values rather than crashing the request
      cookies[key] = chunk.slice(eq + 1).trim()
    }
  }
  return cookies
}

function buildCookieString(name: string, value: string, opts: CookieOptions): string {
  const parts = [`${name}=${encodeURIComponent(value)}`]
  if (opts.maxAge !== null && opts.maxAge !== undefined) parts.push(`Max-Age=${opts.maxAge}`)
  if (opts.path) parts.push(`Path=${opts.path}`)
  if (opts.domain) parts.push(`Domain=${opts.domain}`)
  if (opts.sameSite) parts.push(`SameSite=${opts.sameSite}`)
  if (opts.httpOnly) parts.push('HttpOnly')
  if (opts.secure) parts.push('Secure')
  return parts.join('; ')
}

/**
 * The Tora application class.
 *
 * Create an instance, register middleware and routes, then pass `app.fetch`
 * to your server of choice.
 *
 * @example
 * ```ts
 * const app = new Tora()
 *
 * app.use(logger(), cors())
 * app.onError(errorHandler())
 *
 * app.map({
 *   '/': { get: (ctx) => ctx.text('Hello') },
 * })
 *
 * Deno.serve(app.fetch)
 * ```
 */
export class Tora {
  #root = new RadixNode()
  #staticMap = new Map<string, RouteMatch>()
  #errorHandlers: ErrorHandler[] = []
  #globalMiddlewares: Middleware[] = []

  constructor() {
    this.fetch = this.fetch.bind(this)
  }

  /**
   * Registers one or more global middlewares that run on every request,
   * before any route-level middleware.
   *
   * @example
   * ```ts
   * app.use(requestId(), rateLimiter(), logger(), cors())
   * ```
   */
  use(...middlewares: Middleware[]): this {
    this.#globalMiddlewares.push(...middlewares)
    return this
  }

  /**
   * Registers one or more error handler functions. Called whenever a handler
   * or middleware throws. Handlers chain via `next()`. If none handle the error,
   * a default `500` JSON response is returned.
   *
   * @example
   * ```ts
   * app.onError((err, ctx, next) => {
   *   return ctx.json({ error: err.message }, err.status ?? 500)
   * })
   * ```
   */
  onError(handler: ErrorHandler): this {
    this.#errorHandlers.push(handler)
    return this
  }

  /**
   * Registers routes from a declarative route tree. Can be called multiple
   * times — each call adds routes to the same underlying radix tree.
   *
   * Keys in the tree are HTTP method names, `use` for scoped middleware,
   * or path segments starting with `/` for nested routes.
   *
   * @example
   * ```ts
   * app.map({
   *   '/api': {
   *     use: [auth()],
   *     '/users': {
   *       get: listUsers,
   *       post: route(validate(schema), createUser),
   *       '/:id': { get: getUser, delete: deleteUser },
   *     },
   *   },
   * })
   * ```
   */
  map(tree: RouteTree, basePath = '', parentMiddlewares: Middleware[] = []): void {
    const middlewares = parentMiddlewares.slice()
    if (tree.use) middlewares.push(...tree.use)

    for (const [key, value] of Object.entries(tree)) {
      if (key === 'use' || value === undefined) continue

      if (HTTP_METHODS.has(key.toLowerCase())) {
        const isArray = Array.isArray(value)
        const handler: Handler = isArray ? value.at(-1) as Handler : value as Handler
        const routeMw: Middleware[] = isArray
          ? (value as unknown[]).slice(0, -1) as Middleware[]
          : []
        const finalMw = [...middlewares, ...routeMw]

        this.#add(key, basePath, handler, finalMw)
      } else if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
        if (!key.startsWith('/')) {
          console.warn(
            `[Tora] Unexpected key "${key}" in route tree — path segments must start with "/". Did you mean "/${key}"?`,
          )
        }
        const segment = key.startsWith('/') ? key : `/${key}`
        this.map(value as RouteTree, `${basePath}${segment}`.replace(/\/+/g, '/'), middlewares)
      }
    }
  }

  #add(method: string, path: string, handler: Handler, middlewares: Middleware[]): void {
    const m = method.toUpperCase()
    path = normalizePath(path)
    if (!path.includes(':')) {
      this.#staticMap.set(`${m}:${path}`, { handler, middlewares, params: {} })
    }

    let node = this.#root
    for (const segment of path.split('/').filter(Boolean)) {
      if (segment.startsWith(':')) {
        if (!node.paramChild) {
          node.paramChild = new RadixNode()
          node.paramChild.paramName = segment.slice(1)
        }
        node = node.paramChild
      } else {
        if (!node.children.has(segment)) node.children.set(segment, new RadixNode())
        node = node.children.get(segment)!
      }
    }
    node.handlers[m] = { handler, middlewares, params: {} }
  }

  /**
   * Handles an incoming Web-standard `Request` and returns a `Response`.
   *
   * Bound to the instance in the constructor, so it can be passed directly
   * as a callback without losing `this`:
   *
   * ```ts
   * Deno.serve(app.fetch)
   * ```
   */
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url)
    const path = normalizePath(url.pathname)
    const { method } = request

    // Single lookup — reuse the node for both match and 405 check
    let match: RouteMatch | null = this.#staticMap.get(`${method}:${path}`) ?? null
    let lookupNode: RadixNode | null = null

    if (!match) {
      const { node, params } = this.#lookupNode(path)
      lookupNode = node
      if (node) {
        const route = node.handlers[method]
        match = route ? { ...route, params } : null
      }
    }

    if (!match) {
      const allowed = lookupNode ? Object.keys(lookupNode.handlers) : []
      if (allowed.length) {
        return new Response('405 Method Not Allowed', {
          status: 405,
          headers: { Allow: allowed.join(', ') },
        })
      }
      return new Response('404 Not Found', { status: 404 })
    }

    const store = new Map<string, unknown>()
    let query: Record<string, string> | null = null
    let cookies: Record<string, string> | null = null

    const ctx: Context = {
      req: request,
      params: match.params,
      get query() {
        return (query ??= Object.fromEntries([...url.searchParams]))
      },
      set: (k, v) => store.set(k, v),
      get: <T>(k: string) => store.get(k) as T | undefined,
      header: (n) => request.headers.get(n),
      cookie: (name) =>
        (cookies ??= parseCookieHeader(request.headers.get('cookie') ?? ''))[name] ?? null,
      setCookie: (name, value, opts = {}) => {
        store.set('__cookies__', [
          ...((store.get('__cookies__') as string[]) ?? []),
          buildCookieString(name, value, opts),
        ])
      },
      body: <T>() =>
        request.json().catch(() => {
          throw Object.assign(new Error('Invalid JSON body'), { status: 400 })
        }) as Promise<T>,
      bodyText: () => request.text(),
      bodyForm: () =>
        request.formData().catch(() => {
          throw Object.assign(new Error('Invalid form body'), { status: 400 })
        }),
      text: (c: string, s = 200, h?: Record<string, string>) =>
        new Response(c, { status: s, headers: h }),
      json: (d: unknown, s = 200, h?: Record<string, string>) =>
        Response.json(d, { status: s, headers: h }),
      html: (c: string, s = 200, h?: Record<string, string>) =>
        new Response(c, { status: s, headers: { 'Content-Type': 'text/html', ...h } }),
      redirect: (url, s = 302) => Response.redirect(url, s),
    }

    const global = this.#globalMiddlewares
    const local = match.middlewares
    const total = global.length + local.length
    let index = 0

    // Guard against next() being called more than once per middleware step
    const next: Next = () => {
      const i = index++
      if (i >= total) return match!.handler(ctx)
      const mw = i < global.length ? global[i] : local[i - global.length]
      return mw(ctx, next)
    }

    try {
      const response = await next()
      if (!(response instanceof Response)) {
        throw new Error(`Middleware or handler did not return a Response. Got: ${typeof response}`)
      }
      const pendingCookies = (store.get('__cookies__') as string[]) ?? []
      if (pendingCookies.length) {
        const mutable = new Response(response.body, response)
        for (const cookie of pendingCookies) mutable.headers.append('Set-Cookie', cookie)
        return mutable
      }
      return response
    } catch (err) {
      return this.#runErrorHandlers(err as HttpError, ctx)
    }
  }

  #lookupNode(path: string): { node: RadixNode | null; params: Record<string, string> } {
    let node: RadixNode = this.#root
    const params: Record<string, string> = {}
    for (const segment of path.split('/').filter(Boolean)) {
      if (node.children.has(segment)) {
        node = node.children.get(segment)!
      } else if (node.paramChild) {
        node = node.paramChild
        params[node.paramName!] = segment
      } else {
        return { node: null, params }
      }
    }
    return { node, params }
  }

  #runErrorHandlers(err: HttpError, ctx: Context): Response | Promise<Response> {
    let index = 0
    const next: Next = () => {
      if (index < this.#errorHandlers.length) return this.#errorHandlers[index++](err, ctx, next)
      return ctx.json({ error: err?.message || 'Internal Server Error' }, err?.status ?? 500)
    }
    return next()
  }

  /** Returns the internal radix tree root for use with tree visualiser utilities. */
  getRoot(): TreeNode {
    return this.#root
  }
}
