/**
 * @module
 * Core types for Tora — context, middleware, handlers, route trees, and options.
 */

/** Options for setting a response cookie. */
export interface CookieOptions {
  /** Max age in seconds. */
  maxAge?: number
  /** Cookie path scope. Defaults to the current path if omitted. */
  path?: string
  /** Cookie domain scope. */
  domain?: string
  /** SameSite policy. */
  sameSite?: 'Strict' | 'Lax' | 'None'
  /** Prevents client-side JavaScript from accessing the cookie. */
  httpOnly?: boolean
  /** Restricts the cookie to HTTPS connections. */
  secure?: boolean
}

/**
 * The request context passed to every handler and middleware.
 * Provides access to the raw request, parsed parameters, helpers for reading
 * the request, and factory methods for building responses.
 *
 * The optional generic `P` lets controller functions declare which path params
 * they expect, enabling full type inference without complex generics at the
 * route level.
 *
 * @example
 * ```ts
 * const getBook: TypedHandler<{ id: string }> = (ctx) => {
 *   const id = ctx.params.id // ✅ typed as string
 *   return ctx.json({ id })
 * }
 * ```
 */
export interface Context<P extends Record<string, string> = Record<string, string>> {
  /** The raw Web-standard `Request` object. */
  req: Request
  /** URL path parameters, e.g. `{ id: '42' }` for a route `/:id`. */
  params: P
  /** Parsed query string parameters (lazily evaluated). */
  readonly query: Record<string, string>
  /** Store an arbitrary value for the lifetime of the request. */
  set: (key: string, value: unknown) => void
  /** Retrieve a value previously stored with `set()`. */
  get: <T = unknown>(key: string) => T | undefined
  /** Get a request header by name (case-insensitive). */
  header: (name: string) => string | null
  /** Read a request cookie by name. */
  cookie: (name: string) => string | null
  /** Queue a `Set-Cookie` header on the response. */
  setCookie: (name: string, value: string, opts?: CookieOptions) => void
  /** Parse the request body as JSON. Throws a 400 error on invalid input. */
  body: <T = unknown>() => Promise<T>
  /** Parse the request body as plain text. */
  bodyText: () => Promise<string>
  /** Parse the request body as `FormData`. Throws a 400 error on invalid input. */
  bodyForm: () => Promise<FormData>
  /** Return a plain text response. */
  text: (content: string, status?: number, headers?: Record<string, string>) => Response
  /** Return a JSON response. */
  json: (data: unknown, status?: number, headers?: Record<string, string>) => Response
  /** Return an HTML response. */
  html: (content: string, status?: number, headers?: Record<string, string>) => Response
  /** Return a redirect response. Defaults to status 302. */
  redirect: (url: string, status?: number) => Response
}

/** Calls the next middleware or handler in the chain. */
export type Next = () => Response | Promise<Response>

/** A route handler function. Receives the request context and returns a Response. */
export type Handler = (ctx: Context) => Response | Promise<Response>

/**
 * A typed route handler with explicit path parameter shape.
 * Use this when defining controllers outside of `app.map()` to get full
 * type inference on `ctx.params`.
 *
 * @example
 * ```ts
 * const getBook: TypedHandler<{ id: string }> = (ctx) => {
 *   const id = ctx.params.id // ✅ typed as string
 *   return ctx.json({ id })
 * }
 *
 * app.map({ '/books/:id': { get: getBook } })
 * ```
 */
export type TypedHandler<P extends Record<string, string>> = (
  ctx: Context<P>,
) => Response | Promise<Response>

/**
 * A middleware function. Receives the request context and a `next` function.
 * Must call `next()` to continue the chain, or return a Response to short-circuit.
 */
export type Middleware = (ctx: Context, next: Next) => Response | Promise<Response>

/**
 * An error handler function. Registered via `app.onError()`.
 * Receives the thrown error, the request context, and a `next` function to
 * delegate to the next error handler.
 */
export type ErrorHandler = (err: HttpError, ctx: Context, next: Next) => Response | Promise<Response>

/**
 * An error with an optional HTTP status code.
 * Attach a `status` property to any thrown error to control the response status.
 *
 * @example
 * ```ts
 * const err = new Error('Forbidden')
 * err.status = 403
 * throw err
 * ```
 */
export interface HttpError extends Error {
  /** HTTP status code to use in the error response. Defaults to 500. */
  status?: number
}

/**
 * A route handler value — either a plain handler function or a
 * `[...middleware, handler]` tuple created with `route()`.
 */
export type MethodValue = Handler | [...Middleware[], Handler]

/**
 * A declarative route tree passed to `app.map()`.
 *
 * Keys are HTTP method names (`get`, `post`, etc.), `use` for scoped middleware,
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
 *     },
 *   },
 * })
 * ```
 */
export interface RouteTree {
  /** Middleware scoped to this level and all routes below it. */
  use?: Middleware[]
  get?: MethodValue
  post?: MethodValue
  put?: MethodValue
  delete?: MethodValue
  patch?: MethodValue
  head?: MethodValue
  [path: `/${string}`]: RouteTree
}

/** Internal representation of a matched route, stored on each radix tree node. */
export interface RouteMatch {
  handler: Handler
  middlewares: Middleware[]
  params: Record<string, string>
}

/** Internal radix tree node interface, exposed for use by tree visualiser utilities. */
export interface TreeNode {
  children: Map<string, TreeNode>
  paramChild: TreeNode | null
  paramName: string | null
  handlers: Record<string, RouteMatch>
}

/** Options for the `cors()` middleware. */
export interface CorsOptions {
  /**
   * Allowed origin(s). Pass `'*'` to allow all origins, a string for a single
   * origin, or an array for multiple. Defaults to `'*'`.
   */
  origin?: string | string[]
  /** Allowed HTTP methods. Defaults to `['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS']`. */
  methods?: string[]
  /** Allowed request headers. Defaults to `['Content-Type', 'Authorization']`. */
  allowHeaders?: string[]
  /** Response headers to expose to the browser. */
  exposeHeaders?: string[]
  /** Whether to allow credentials (cookies, auth headers). Defaults to `false`. */
  credentials?: boolean
  /** Preflight cache duration in seconds. Defaults to `86400` (24 hours). */
  maxAge?: number
}

/** Options for the `rateLimiter()` middleware. */
export interface RateLimiterOptions {
  /** Maximum number of requests allowed per window. Defaults to `60`. */
  limit?: number
  /** Time window in milliseconds. Defaults to `60_000` (1 minute). */
  window?: number
  /** Custom function to derive a rate-limit key from the request context. Defaults to `x-forwarded-for`. */
  keyBy?: (ctx: Context) => string
}
