import type { Middleware, RateLimiterOptions } from '../types.ts'

export function rateLimiter(
  { limit = 60, window = 60_000, keyBy }: RateLimiterOptions = {},
): Middleware {
  const buckets = new Map<string, { tokens: number; reset: number }>()
  const getKey = keyBy ?? ((ctx) => ctx.header('x-forwarded-for') ?? 'unknown')

  // sweep expired buckets every window to keep memory bounded
  const sweepInterval = setInterval(() => {
    const now = Date.now()
    for (const [key, bucket] of buckets) {
      if (now > bucket.reset) buckets.delete(key)
    }
  }, window)
  // unref so the interval doesn't keep the Node process alive
  const timer = sweepInterval as unknown as { unref?: () => void }
  timer.unref?.()

  return async (ctx, next) => {
    const key = getKey(ctx)
    const now = Date.now()
    const bucket = buckets.get(key)

    if (!bucket || now > bucket.reset) {
      buckets.set(key, { tokens: limit - 1, reset: now + window })
      return next()
    }

    if (bucket.tokens <= 0) return ctx.json({ error: 'Too Many Requests' }, 429)

    bucket.tokens--
    return next()
  }
}
