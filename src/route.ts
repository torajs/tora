import type { Handler, Middleware } from './types.ts'

/**
 * Type-safe helper for defining route-level middleware + handler tuples.
 * Enforces that the last argument is a Handler and all preceding args are Middleware.
 *
 * @example
 * app.map({
 *   '/users': {
 *     post: route(auth(), validate(schema), createUser),
 *   },
 * })
 */
export function route<T extends [...Middleware[], Handler]>(...args: T): T {
  return args
}
