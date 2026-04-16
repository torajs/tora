export interface CookieOptions {
  maxAge?: number
  path?: string
  domain?: string
  sameSite?: 'Strict' | 'Lax' | 'None'
  httpOnly?: boolean
  secure?: boolean
}

export interface Context<P extends Record<string, string> = Record<string, string>> {
  req: Request
  params: P
  readonly query: Record<string, string>
  set: (key: string, value: unknown) => void
  get: <T = unknown>(key: string) => T | undefined
  header: (name: string) => string | null
  cookie: (name: string) => string | null
  setCookie: (name: string, value: string, opts?: CookieOptions) => void
  body: <T = unknown>() => Promise<T>
  bodyText: () => Promise<string>
  bodyForm: () => Promise<FormData>
  text: (content: string, status?: number, headers?: Record<string, string>) => Response
  json: (data: unknown, status?: number, headers?: Record<string, string>) => Response
  html: (content: string, status?: number, headers?: Record<string, string>) => Response
  redirect: (url: string, status?: number) => Response
}

export type Next = () => Response | Promise<Response>

export type Handler = (ctx: Context) => Response | Promise<Response>

/**
 * Use this when defining handlers outside of `app.map()` to get typed `ctx.params`.
 *
 * @example
 * ```ts
 * const getBook: TypedHandler<{ id: string }> = (ctx) => {
 *   return ctx.json({ id: ctx.params.id })
 * }
 * ```
 */
export type TypedHandler<P extends Record<string, string>> = (
  ctx: Context<P>,
) => Response | Promise<Response>

export type Middleware = (ctx: Context, next: Next) => Response | Promise<Response>

export type ErrorHandler = (err: HttpError, ctx: Context, next: Next) => Response | Promise<Response>

export interface HttpError extends Error {
  status?: number
}

export type MethodValue = Handler | [...Middleware[], Handler]

export interface RouteTree {
  use?: Middleware[]
  get?: MethodValue
  post?: MethodValue
  put?: MethodValue
  delete?: MethodValue
  patch?: MethodValue
  head?: MethodValue
  [path: `/${string}`]: RouteTree
}

// Internal types
export interface RouteMatch {
  handler: Handler
  middlewares: Middleware[]
  params: Record<string, string>
}

export interface TreeNode {
  children: Map<string, TreeNode>
  paramChild: TreeNode | null
  paramName: string | null
  handlers: Record<string, RouteMatch>
}

export interface CorsOptions {
  origin?: string | string[]
  methods?: string[]
  allowHeaders?: string[]
  exposeHeaders?: string[]
  credentials?: boolean
  maxAge?: number
}

export interface RateLimiterOptions {
  limit?: number
  window?: number
  keyBy?: (ctx: Context) => string
}
