import { assertEquals } from '@std/assert'
import { Tora } from './tora.ts'

function req(method: string, path: string, init?: RequestInit): Request {
  return new Request(`http://localhost${path}`, { method, ...init })
}

Deno.test('GET basic route', async () => {
  const app = new Tora()
  app.map({ '/hello': { get: (ctx) => ctx.text('hello') } })

  const res = await app.fetch(req('GET', '/hello'))
  assertEquals(res.status, 200)
  assertEquals(await res.text(), 'hello')
})

Deno.test('404 on unknown route', async () => {
  const app = new Tora()
  const res = await app.fetch(req('GET', '/nope'))
  assertEquals(res.status, 404)
})

Deno.test('405 on wrong method', async () => {
  const app = new Tora()
  app.map({ '/hello': { get: (ctx) => ctx.text('hello') } })

  const res = await app.fetch(req('POST', '/hello'))
  assertEquals(res.status, 405)
})

Deno.test('URL params', async () => {
  const app = new Tora()
  app.map({ '/users/:id': { get: (ctx) => ctx.json({ id: ctx.params.id }) } })

  const res = await app.fetch(req('GET', '/users/42'))
  assertEquals(res.status, 200)
  assertEquals(await res.json(), { id: '42' })
})

Deno.test('global middleware runs', async () => {
  const app = new Tora()
  const hits: string[] = []

  app.use(async (ctx, next) => {
    hits.push('mw')
    return next()
  })
  app.map({ '/': { get: (ctx) => ctx.text('ok') } })

  await app.fetch(req('GET', '/'))
  assertEquals(hits, ['mw'])
})

Deno.test('scoped middleware only runs on matched routes', async () => {
  const app = new Tora()
  const hits: string[] = []

  app.map({
    '/api': {
      use: [async (ctx, next) => { hits.push('scoped'); return next() }],
      '/data': { get: (ctx) => ctx.text('data') },
    },
    '/public': { get: (ctx) => ctx.text('public') },
  })

  await app.fetch(req('GET', '/api/data'))
  assertEquals(hits, ['scoped'])

  await app.fetch(req('GET', '/public'))
  assertEquals(hits, ['scoped']) // no new entry
})

Deno.test('error handler catches thrown errors', async () => {
  const app = new Tora()
  app.onError((err, ctx) => ctx.json({ error: err.message }, err.status ?? 500))
  app.map({
    '/boom': {
      get: () => { throw Object.assign(new Error('oops'), { status: 422 }) },
    },
  })

  const res = await app.fetch(req('GET', '/boom'))
  assertEquals(res.status, 422)
  assertEquals(await res.json(), { error: 'oops' })
})

Deno.test('json response', async () => {
  const app = new Tora()
  app.map({ '/data': { get: (ctx) => ctx.json({ ok: true }) } })

  const res = await app.fetch(req('GET', '/data'))
  assertEquals(res.status, 200)
  assertEquals(await res.json(), { ok: true })
})
