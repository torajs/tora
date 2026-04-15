/**
 * Route tree visualiser utilities for Tora.
 *
 * Two standalone functions are provided — import only what you need:
 * - `tree(app)` — full chain view showing every middleware and handler by name
 * - `treeCompact(app)` — compact view showing methods with middleware counts inline
 *
 * @module
 */

import type { Tora } from './tora.ts'
import type { RouteMatch, TreeNode } from './types.ts'

function fnName(fn: { name: string }): string {
  return fn.name || '<anonymous>'
}

function walkFull(node: TreeNode, prefix = ''): string {
  const entries: [string, TreeNode][] = [...node.children.entries()]
  if (node.paramChild) entries.push([`:${node.paramChild.paramName}`, node.paramChild])
  return entries.map(([segment, child], i) => {
    const last = i === entries.length - 1
    const connector = last ? '└── ' : '├── '
    const childPrefix = prefix + (last ? '    ' : '│   ')
    const methods = Object.entries(child.handlers)
    let line = `${prefix}${connector}${segment}\n`
    methods.forEach(([m, route]: [string, RouteMatch], j) => {
      const methodLast = j === methods.length - 1 && !child.children.size && !child.paramChild
      const chain = [...route.middlewares.map(fnName), fnName(route.handler)].join(' → ')
      line += `${childPrefix}${methodLast ? '└── ' : '├── '}${m}: ${chain}\n`
    })
    return line + walkFull(child, childPrefix)
  }).join('')
}

function walkCompact(node: TreeNode, prefix = ''): string {
  const entries: [string, TreeNode][] = [...node.children.entries()]
  if (node.paramChild) entries.push([`:${node.paramChild.paramName}`, node.paramChild])
  return entries.map(([segment, child], i) => {
    const last = i === entries.length - 1
    const connector = last ? '└── ' : '├── '
    const childPrefix = prefix + (last ? '    ' : '│   ')
    const methods = Object.entries(child.handlers)
      .map(([m, route]: [string, RouteMatch]) => {
        const count = route.middlewares.length
        return count > 0 ? `${m} (${count})` : m
      })
    const label = `${segment}${methods.length ? ` [${methods.join(', ')}]` : ''}`
    return `${prefix}${connector}${label}\n` + walkCompact(child, childPrefix)
  }).join('')
}

/**
 * Returns a full route tree string showing the complete middleware → handler
 * chain for every registered route.
 *
 * Named functions show their name. Anonymous arrows show as `<anonymous>`.
 *
 * @example
 * ```ts
 * console.log(tree(app))
 * // 🐯 Tora
 * // /
 * // └── api
 * //     └── users
 * //         ├── GET: auth → listUsers
 * //         └── POST: auth → validate → createUser
 * ```
 */
export function tree(app: Tora): string {
  const root = app.getRoot()
  const rootMethods = Object.entries(root.handlers)
  let result = `🐯 Tora\n/\n`
  rootMethods.forEach(([m, route]: [string, RouteMatch], i) => {
    const last = i === rootMethods.length - 1 && !root.children.size && !root.paramChild
    const chain = [...route.middlewares.map(fnName), fnName(route.handler)].join(' → ')
    result += `${last ? '└── ' : '├── '}${m}: ${chain}\n`
  })
  return result + walkFull(root)
}

/**
 * Returns a compact route tree string showing each route's methods inline
 * with the middleware count in parentheses.
 *
 * Useful for a quick overview of large APIs without the noise of full chain names.
 *
 * @example
 * ```ts
 * console.log(treeCompact(app))
 * // 🐯 Tora
 * // / [GET]
 * // └── api
 * //     └── users [GET (1), POST (2)]
 * ```
 */
export function treeCompact(app: Tora): string {
  const root = app.getRoot()
  const rootMethods = Object.entries(root.handlers)
    .map(([m, route]: [string, RouteMatch]) => {
      const count = route.middlewares.length
      return count > 0 ? `${m} (${count})` : m
    })
  const rootLabel = `/${rootMethods.length ? ` [${rootMethods.join(', ')}]` : ''}`
  return `🐯 Tora\n${rootLabel}\n` + walkCompact(root)
}
