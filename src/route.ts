import type { Handler, Middleware } from './types.ts'

/**
 * Enforces [...Middleware[], Handler] tuple shape at the type level.
 * A plain array gives you no such guarantee.
 */
export function route<T extends [...Middleware[], Handler]>(...args: T): T {
  return args
}
