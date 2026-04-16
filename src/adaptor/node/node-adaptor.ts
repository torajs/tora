/**
 * @module
 * Node.js adapter for running a Tora app on Node's built-in `http` module.
 *
 * @example
 * ```ts
 * import { Tora } from '@torajs/tora'
 * import { serve } from '@torajs/tora/node'
 *
 * const app = new Tora()
 * app.map({ '/': { get: (ctx) => ctx.text('Hello') } })
 * serve(app, 3000, () => console.log('http://localhost:3000'))
 * ```
 */

import http from 'node:http'
import type { Tora } from '../../tora.ts'

/**
 * Creates a Node.js `http.RequestListener` that bridges Tora's Web-standard
 * `fetch()` handler to Node's `IncomingMessage` / `ServerResponse` API.
 *
 * Use this when you need direct access to the underlying `http.Server` instance,
 * for example to attach WebSocket handlers or configure keep-alive settings.
 *
 * @example
 * ```ts
 * import http from 'node:http'
 * import { createNodeAdapter } from '@torajs/tora/node'
 *
 * const server = http.createServer(createNodeAdapter(app))
 * server.listen(3000)
 * ```
 */
export function createNodeAdapter(app: Tora): http.RequestListener {
  return (req, res) => {
    const base = `http://${req.headers.host || 'localhost'}`
    const url = new URL(req.url!, base)

    const webRequest = new Request(url.toString(), {
      method: req.method,
      headers: new Headers(req.headers as Record<string, string>),
      body: ['GET', 'HEAD'].includes(req.method!) ? null : req as unknown as BodyInit,
      // @ts-ignore — duplex is required for streaming body in Node
      duplex: 'half',
    })

    app.fetch(webRequest)
      .then(async (webResponse) => {
        // Collect headers first — writeHead must be called once with all headers
        // to avoid them being silently dropped after the status line is written
        const headers: Record<string, string | string[]> = {}
        webResponse.headers.forEach((value, key) => {
          const existing = headers[key]
          if (existing !== undefined) {
            headers[key] = Array.isArray(existing) ? [...existing, value] : [existing, value]
          } else {
            headers[key] = value
          }
        })
        res.writeHead(webResponse.status, headers)

        if (webResponse.body) {
          const reader = webResponse.body.getReader()
          while (true) {
            const { done, value } = await reader.read()
            if (done) break
            res.write(value)
          }
        }
        res.end()
      })
      .catch((err: Error) => {
        console.error(err)
        if (!res.headersSent) res.writeHead(500)
        res.end('Internal Server Error')
      })
  }
}

/**
 * Creates a Node.js HTTP server and starts listening on the given port.
 *
 * @param app - The Tora application instance.
 * @param port - The port number to listen on.
 * @param callback - Optional callback invoked once the server is ready.
 *
 * @example
 * ```ts
 * serve(app, 3000, () => console.log('http://localhost:3000'))
 * ```
 */
export function serve(app: Tora, port: number, callback?: () => void): void {
  const server = http.createServer(createNodeAdapter(app))
  server.listen(port, callback)
}
