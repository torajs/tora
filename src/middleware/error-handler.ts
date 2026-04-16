import type { ErrorHandler } from '../types.ts'

export function errorHandler(): ErrorHandler {
  return (err, ctx, _next) => {
    console.error(`[ERROR] ${err?.message ?? 'Unknown error'}`, err?.stack ?? '')
    return ctx.json({ error: err?.message ?? 'Internal Server Error' }, err?.status ?? 500)
  }
}
