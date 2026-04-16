/**
 * @module
 * Tora — a lightweight, fast web framework for Deno and Node.js.
 *
 * Built around a unique declarative `map()` API that pre-computes middleware
 * chains at registration time, resulting in zero per-request composition overhead.
 *
 * @example
 * ```ts
 * import { Tora, route, logger, cors } from '@torajs/tora'
 *
 * const app = new Tora()
 * app.use(logger(), cors())
 *
 * app.map({
 *   '/': { get: (ctx) => ctx.text('Hello world') },
 *   '/api': {
 *     use: [auth()],
 *     '/users': { get: listUsers, post: route(validate(schema), createUser) },
 *   },
 * })
 *
 * Deno.serve(app.fetch)
 * ```
 */

export { Tora } from './tora.ts'
export { route } from './route.ts'
export { tree, treeCompact } from './tree.ts'
export type {
  Context,
  CookieOptions,
  ErrorHandler,
  Handler,
  TypedHandler,
  HttpError,
  Middleware,
  Next,
  RouteMatch,
  RouteTree,
  MethodValue,
  CorsOptions,
  RateLimiterOptions,
} from './types.ts'

// Middlewares
export { cors } from './middlewares/cors.ts'
export { errorHandler } from './middlewares/error-handler.ts'
export { logger } from './middlewares/logger.ts'
export { rateLimiter } from './middlewares/rate-limiter.ts'
export { requestId } from './middlewares/request-id.ts'
