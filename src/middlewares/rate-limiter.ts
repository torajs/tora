/**
 * In-memory token bucket rate limiter middleware for Tora.
 * @module
 */

import type { Middleware, RateLimiterOptions } from '../types.ts'

/**
 * Creates an in-memory token bucket rate limiter middleware.
 *
 * Limits requests per client within a sliding time window. Expired buckets
 * are swept automatically on each window interval to keep memory bounded.
 * Returns `429 Too Many Requests` when the limit is exceeded.
 *
 * @param options - Rate limiter configuration.
 *
 * @example
 * ```ts
 * app.use(rateLimiter({
 *   limit: 100,      // requests per window
 *   window: 60_000,  // 1 minute in ms
 *   keyBy: (ctx) => ctx.header('x-forwarded-for') ?? 'unknown',
 * }))
 * ```
 */
export function rateLimiter(
  { limit = 60, window = 60_000, keyBy }: RateLimiterOptions = {},
): Middleware {
  const buckets = new Map<string, { tokens: number; reset: number }>()
  const getKey = keyBy ?? ((ctx) => ctx.header('x-forwarded-for') ?? 'unknown')

  // Periodically sweep expired buckets to prevent unbounded memory growth
  const sweep = (): void => {
    const now = Date.now()
    for (const [key, bucket] of buckets) {
      if (now > bucket.reset) buckets.delete(key)
    }
  }
  const sweepInterval = setInterval(sweep, window)
  // In Node, unref() prevents the interval from keeping the process alive
  // Cast through unknown since Deno types setInterval as returning number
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
