import type { Middleware } from '../types.ts'

export function requestId(): Middleware {
  return async (ctx, next) => {
    const id = ctx.header('x-request-id') ?? crypto.randomUUID()
    ctx.set('requestId', id)

    const response = await next()

    const mutable = new Response(response.body, response)
    mutable.headers.set('X-Request-Id', id)
    return mutable
  }
}
