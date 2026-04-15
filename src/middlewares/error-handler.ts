/**
 * Structured error handler middleware for Tora.
 * @module
 */

import type { ErrorHandler } from '../types.ts'

/**
 * Creates a structured JSON error handler. Logs the error to stderr and
 * returns a JSON response using the error's `status` property (defaults to 500).
 *
 * Register with `app.onError()`:
 *
 * @example
 * ```ts
 * app.onError(errorHandler())
 * // [ERROR] Something went wrong
 * // Response: { "error": "Something went wrong" } — 500
 * ```
 */
export function errorHandler(): ErrorHandler {
  return (err, ctx, _next) => {
    console.error(`[ERROR] ${err?.message ?? 'Unknown error'}`, err?.stack ?? '')
    return ctx.json({ error: err?.message ?? 'Internal Server Error' }, err?.status ?? 500)
  }
}
