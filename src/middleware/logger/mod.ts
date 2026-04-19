import type { Middleware } from '../../types.ts'

export function logger(): Middleware {
  return async (ctx, next) => {
    const start = Date.now()
    const { method } = ctx.req
    const { pathname } = new URL(ctx.req.url)

    const response = await next()

    console.log(
      `[${new Date().toISOString()}] ${method} ${pathname} ${response?.status ?? '???'} - ${Date.now() - start}ms`,
    )

    return response
  }
}
