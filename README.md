# 🐯 Tora

Named after the Japanese word for tiger, Tora is a high-performance, minimalist web framework designed around native Web Standards. Compatible with Deno, Bun and Node.js, it features a specialized declarative map() API that compiles middleware sequences during the boot phase, ensuring maximum efficiency with no added processing cost per request.

## Why Tora?

### Pre-computed middleware chains

Most frameworks resolve middleware at request time. Express walks a global stack, Koa composes closures lazily. Tora does none of that.

Because `map()` declares the entire route tree upfront, Tora fully resolves which middlewares apply to each route at registration time. Every route gets a flat, pre-built `[...globalMw, ...scopedMw, ...routeMw]` array baked in. At request time `fetch()` does a single linear iteration over that array — no path matching, no closure composition, no runtime middleware resolution. The cost is paid once at startup.

### Scoped middleware that reads like your structure

The `use` key cascades middleware down the tree. The shape of your middleware config mirrors the shape of your API — no separate `router.use('/api', auth)` calls scattered around.

```ts
app.map({
  '/api': {
    use: [auth()],          // applies to everything under /api
    '/admin': {
      use: [adminOnly()],   // stacks on top for /admin routes
      get: dashboard,
    },
  },
})
```

### Composable by default

Route subtrees are plain objects. Split them across files and compose with spread — no framework-specific API needed.

```ts
import { usersRoutes } from './routes/users.ts'
import { adminRoutes } from './routes/admin.ts'

app.map({
  '/api': {
    use: [auth()],
    ...usersRoutes,
    '/admin': adminRoutes,
  },
})
```

---

## Installation

### Deno / JSR

```ts
import { Tora } from 'jsr:@tora/tora'
```

### Node.js (npm)

```bash
npm install @torajs/tora
```

Requires Node 18+.

---

## Quick start

```ts
import { Tora } from 'jsr:@tora/tora'

const app = new Tora()

app.map({
  '/': {
    get: (ctx) => ctx.text('Hello world'),
  },
})

Deno.serve(app.fetch)
```

---

## The `map()` API

`map()` is the core of Tora. Your entire API is a single nested object. Keys are path segments, HTTP method names, or `use` for middleware.

### Basic routes

```ts
app.map({
  '/': {
    get: (ctx) => ctx.text('Home'),
    post: (ctx) => ctx.json({ created: true }, 201),
  },
  '/about': {
    get: (ctx) => ctx.text('About'),
  },
})
```

### Nested paths

```ts
app.map({
  '/api': {
    '/users': {
      get: (ctx) => ctx.text('User list'),   // GET /api/users
      post: (ctx) => ctx.text('Create'),     // POST /api/users
      '/:id': {
        get: (ctx) => ctx.text('One user'),  // GET /api/users/:id
        delete: (ctx) => ctx.text('Delete'), // DELETE /api/users/:id
      },
    },
  },
})
```

### URL parameters

Parameters are prefixed with `:` and available on `ctx.params`:

```ts
'/:id': {
  get: (ctx) => ctx.json({ id: ctx.params.id }),
}
```

### Supported HTTP methods

`get`, `post`, `put`, `delete`, `patch`, `head`

### Multiple `map()` calls

`map()` calls are additive — each one registers more routes into the same radix tree. Splitting by domain is a natural way to organise larger apps:

```ts
app.map({ '/api/users': usersRoutes })
app.map({ '/api/orders': ordersRoutes })
app.map({ '/api/products': productsRoutes })
```

---

## Route-level middleware with `route()`

Use the `route()` helper to attach middleware to a single route. It enforces at the type level that the last argument is a `Handler` and all preceding arguments are `Middleware` — a plain array gives you no such guarantee.

```ts
import { Tora, route } from 'jsr:@tora/tora'

app.map({
  '/api/users': {
    post: route(auth(), validate(schema), createUser),
    //    ^^^^^ TypeScript enforces: [...Middleware[], Handler]
  },
})
```

Without `route()`, a plain array works at runtime but the types are loose — putting the handler in the wrong position is a silent runtime bug. `route()` makes that a compile error.

---

## Scoped middleware with `use`

Add a `use` key at any level. Middleware cascades down to all routes at that level and below.

```ts
app.map({
  '/api': {
    use: [auth()],
    '/users': {
      get: listUsers,       // auth runs here
      '/:id': {
        get: getUser,       // and here
      },
    },
    '/admin': {
      use: [adminOnly()],
      get: adminDashboard,  // auth + adminOnly run here
    },
  },
})
```

Execution order for `GET /api/admin`: `auth → adminOnly → adminDashboard`

---

## Global middleware

`app.use()` registers middleware that runs on every request, before any route-level middleware:

```ts
app.use(requestId(), rateLimiter(), logger(), cors())
```

---

## Error handling

`app.onError()` registers error handlers. Called whenever a handler or middleware throws. Multiple handlers chain via `next()`. If none handle it, a default `500` JSON response is returned.

```ts
app.onError((err, ctx, next) => {
  console.error(err)
  return ctx.json({ error: err.message }, err.status ?? 500)
})
```

Attach a `status` property to errors for custom HTTP codes:

```ts
const err = new Error('Forbidden')
err.status = 403
throw err
```

---

## Request context (`ctx`)

Every handler and middleware receives `ctx`:

| Property / Method                   | Description                                      |
| ----------------------------------- | ------------------------------------------------ |
| `ctx.req`                           | Raw `Request` object                             |
| `ctx.params`                        | URL parameters e.g. `{ id: '42' }`               |
| `ctx.query`                         | Parsed query string (lazy) e.g. `{ page: '1' }`  |
| `ctx.header(name)`                  | Get a request header                             |
| `ctx.cookie(name)`                  | Read a request cookie                            |
| `ctx.setCookie(name, value, opts)`  | Set a response cookie                            |
| `ctx.body<T>()`                     | Parse request body as JSON                       |
| `ctx.bodyText()`                    | Parse request body as plain text                 |
| `ctx.bodyForm()`                    | Parse request body as `FormData`                 |
| `ctx.set(key, value)`               | Store a value for the lifetime of the request    |
| `ctx.get<T>(key)`                   | Retrieve a stored value                          |
| `ctx.text(content, status?)`        | Return a text response                           |
| `ctx.json(data, status?)`           | Return a JSON response                           |
| `ctx.html(content, status?)`        | Return an HTML response                          |
| `ctx.redirect(url, status?)`        | Return a redirect (default 302)                  |

### Cookies

```ts
// Read
const token = ctx.cookie('session')

// Write
ctx.setCookie('session', 'abc123', {
  httpOnly: true,
  secure: true,
  sameSite: 'Lax',
  maxAge: 3600,
  path: '/',
})
return ctx.json({ ok: true })
```

### Sharing data between middlewares

```ts
// In middleware
ctx.set('user', { id: 1, name: 'Alice' })

// In handler
const user = ctx.get<{ id: number; name: string }>('user')
```

---

## Bundled middlewares

### `logger()`

Logs method, path, status, and response time to stdout.

```ts
import { logger } from 'jsr:@tora/tora'

app.use(logger())
// [2026-04-10T12:00:00.000Z] GET /api/users 200 - 3ms
```

### `cors(options?)`

Handles CORS headers and preflight `OPTIONS` requests.

```ts
import { cors } from 'jsr:@tora/tora'

app.use(cors({
  origin: ['https://myapp.com', 'https://staging.myapp.com'],
  credentials: true,
  allowHeaders: ['Content-Type', 'Authorization'],
  exposeHeaders: ['X-Request-Id'],
  maxAge: 86400,
}))
```

Defaults to `origin: '*'` with no credentials.

### `rateLimiter(options?)`

In-memory token bucket rate limiter. Expired buckets are swept automatically on each window interval so memory stays bounded.

```ts
import { rateLimiter } from 'jsr:@tora/tora'

app.use(rateLimiter({
  limit: 100,       // requests per window
  window: 60_000,   // window in ms (default: 1 min)
  keyBy: (ctx) => ctx.header('x-forwarded-for') ?? 'unknown',
}))
```

Returns `429 Too Many Requests` when the limit is exceeded.

### `requestId()`

Stamps each request with a unique ID. Reuses `X-Request-Id` if already present (e.g. from a proxy). Echoed back in the `X-Request-Id` response header.

```ts
import { requestId } from 'jsr:@tora/tora'

app.use(requestId())

// Access in handlers/middleware:
const id = ctx.get('requestId')
```

### `errorHandler()`

Structured JSON error responses with console logging.

```ts
import { errorHandler } from 'jsr:@tora/tora'

app.onError(errorHandler())
// [ERROR] Something went wrong
// { "error": "Something went wrong" } — 500
```

---

## Validation

Tora doesn't include a built-in validator — use whatever you prefer. The `route()` helper makes attaching a validation middleware clean and type-safe:

```ts
import { z } from 'zod'
import type { Context, Next } from 'jsr:@tora/tora'

const validate = (schema: z.ZodType) => async (ctx: Context, next: Next) => {
  const result = schema.safeParse(await ctx.body())
  if (!result.success) return ctx.json({ error: result.error.flatten() }, 400)
  ctx.set('body', result.data)
  return next()
}

app.map({
  '/api/users': {
    post: route(validate(z.object({ name: z.string(), age: z.number() })), createUser),
  },
})
```

Works with Zod, Valibot, TypeBox, or anything else.

---

## Route tree visualiser

Two visualiser functions are available as standalone imports — tree-shakeable and optional.

### `tree(app)` — full chain

Shows the complete middleware → handler chain for every route.

```ts
import { tree } from 'jsr:@tora/tora'

console.log(tree(app))
```

```
🐯 Tora
/
├── GET: showUrl
└── app
    ├── GET: middlewareA → middlewareA → showUrl
    └── POST: middlewareA → showUrl
```

Named functions show their name. Anonymous arrows show as `<anonymous>` — a useful nudge to name your handlers.

### `treeCompact(app)` — method + count

Shows methods inline with the middleware count in parentheses. Useful for a quick overview of large APIs.

```ts
import { treeCompact } from 'jsr:@tora/tora'

console.log(treeCompact(app))
```

```
🐯 Tora
/ [GET]
├── api
│   ├── users [GET, POST]
│   └── :id [GET (1), DELETE (1)]
└── app [GET (2), POST (1)]
```

---

## Node.js

Use the included adapter to run on Node 18+:

```ts
import { Tora } from '@torajs/tora'
import { serve } from '@torajs/tora/node'

const app = new Tora()
app.map({ ... })
serve(app, 3000, () => console.log('http://localhost:3000'))
```

Or use `createNodeAdapter` directly if you need the raw `http.Server`:

```ts
import http from 'node:http'
import { createNodeAdapter } from '@torajs/tora/node'

const server = http.createServer(createNodeAdapter(app))
server.listen(3000)
```

---

## Full example

```ts
import { Tora, route, tree } from 'jsr:@tora/tora'
import { logger, cors, rateLimiter, requestId, errorHandler } from 'jsr:@tora/tora'
import type { Context, Next } from 'jsr:@tora/tora'

const app = new Tora()

app.onError(errorHandler())
app.use(requestId(), rateLimiter(), logger(), cors())

const auth = async (ctx: Context, next: Next) => {
  const token = ctx.header('authorization')
  if (!token) return ctx.json({ error: 'Unauthorized' }, 401)
  ctx.set('token', token)
  return next()
}

app.map({
  '/': {
    get: (ctx) => ctx.text('Hello'),
  },
  '/api': {
    use: [auth],
    '/users': {
      get: (ctx) => ctx.json({ users: [] }),
      post: route(auth, (ctx) => ctx.json({ created: true }, 201)),
      '/:id': {
        get: (ctx) => ctx.json({ id: ctx.params.id }),
        delete: (ctx) => ctx.json({ deleted: ctx.params.id }),
      },
    },
  },
})

console.log(tree(app))
Deno.serve(app.fetch)
```
