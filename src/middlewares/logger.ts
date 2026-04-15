/**
 * Request logger middleware for Tora.
 * @module
 */

import type { Middleware } from '../types.ts'

/**
 * Creates a request logger middleware. Logs the HTTP method, path, response
 * status, and elapsed time to stdout after each request completes.
 *
 * @example
 * ```ts
 * app.use(logger())
 * // [2026-04-14T12:00:00.000Z] GET /api/users 200 - 3ms
 * ```
 */
export function logger(): Middleware {
  return async (ctx, next) => {
    const start = Date.now()
    const { method } = ctx.req
    const { pathname } = new URL(ctx.req.url)

    const response = await next()

    console.log(
      `[${new Date().toISOString()}] ${method} ${pathname} ${response?.status ?? '???'} - ${
        Date.now() - start
      }ms`,
    )

    return response
  }
}
