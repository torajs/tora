/**
 * CORS middleware for Tora. Handles preflight `OPTIONS` requests and attaches
 * the appropriate `Access-Control-*` headers to all responses.
 *
 * @module
 */

import type { CorsOptions, Middleware } from '../types.ts'

/**
 * Creates a CORS middleware with the given options.
 *
 * Handles preflight `OPTIONS` requests automatically and attaches
 * `Access-Control-*` headers to all other responses.
 *
 * @param options - CORS configuration. Defaults to `origin: '*'`.
 *
 * @example
 * ```ts
 * app.use(cors({
 *   origin: ['https://myapp.com'],
 *   credentials: true,
 *   allowHeaders: ['Content-Type', 'Authorization'],
 * }))
 * ```
 */
export function cors(options: CorsOptions = {}): Middleware {
  const {
    origin = '*',
    methods = ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowHeaders = ['Content-Type', 'Authorization'],
    exposeHeaders = [],
    credentials = false,
    maxAge = 86400,
  } = options

  return async (ctx, next) => {
    const requestOrigin = ctx.header('origin')

    const resolvedOrigin = origin === '*'
      ? '*'
      : Array.isArray(origin)
      ? (origin.includes(requestOrigin!) ? requestOrigin : null)
      : origin === requestOrigin
      ? origin
      : null

    const corsHeaders: Record<string, string> = {}
    if (resolvedOrigin) corsHeaders['Access-Control-Allow-Origin'] = resolvedOrigin
    if (credentials) corsHeaders['Access-Control-Allow-Credentials'] = 'true'
    if (exposeHeaders.length) {
      corsHeaders['Access-Control-Expose-Headers'] = exposeHeaders.join(', ')
    }

    if (ctx.req.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          ...corsHeaders,
          'Access-Control-Allow-Methods': methods.join(', '),
          'Access-Control-Allow-Headers': allowHeaders.join(', '),
          'Access-Control-Max-Age': String(maxAge),
        },
      })
    }

    const response = await next()

    // Reconstruct the response to avoid mutating potentially immutable headers
    const mutable = new Response(response.body, response)
    for (const [key, value] of Object.entries(corsHeaders)) {
      mutable.headers.set(key, value)
    }
    return mutable
  }
}
