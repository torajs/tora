/**
 * Request ID middleware for Tora.
 * @module
 */

import type { Middleware } from '../types.ts'

/**
 * Creates a request ID middleware. Assigns a unique ID to each request,
 * reusing the `X-Request-Id` header if already present (e.g. from a proxy).
 *
 * The ID is stored on the context via `ctx.set('requestId', id)` and echoed
 * back in the `X-Request-Id` response header.
 *
 * @example
 * ```ts
 * app.use(requestId())
 *
 * // Access in handlers or downstream middleware:
 * const id = ctx.get('requestId')
 * ```
 */
export function requestId(): Middleware {
  return async (ctx, next) => {
    const id = ctx.header('x-request-id') ?? crypto.randomUUID()
    ctx.set('requestId', id)

    const response = await next()

    // Reconstruct the response to avoid mutating potentially immutable headers
    const mutable = new Response(response.body, response)
    mutable.headers.set('X-Request-Id', id)
    return mutable
  }
}
