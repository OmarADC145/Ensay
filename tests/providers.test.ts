import assert from 'node:assert/strict'
import { Resolver } from 'node:dns/promises'
import { EventEmitter, once } from 'node:events'
import { createServer, type IncomingMessage } from 'node:http'
import https, { type RequestOptions } from 'node:https'
import { Readable } from 'node:stream'
import test, { type TestContext } from 'node:test'
import { createProviders } from '../apps/server/providers.ts'
import { protect, RequestError, respond } from '../apps/server/http.ts'

const shop = 'fixture.myshopify.com'
const token = ['shpat', 'x'.repeat(24)].join('_')
const githubToken = ['github', 'pat', 'x'.repeat(24)].join('_')
const github = { provider: 'github', target: 'example/demo' }
const shopify = { provider: 'shopify', target: shop, token }
type Reply = { status?: number; body: unknown; incomplete?: boolean }
async function fixture(t: TestContext) {
  const provider = createProviders()
  const calls: { options: RequestOptions; body?: string }[] = []
  const dns: string[] = []
  let address = '1.1.1.1'
  let reply: Reply | undefined
  t.mock.method(Resolver.prototype, 'resolve4', async (host: string) => {
    dns.push(host)
    return [address]
  })
  t.mock.method(
    https,
    'request',
    (options: RequestOptions, callback: (res: IncomingMessage) => void) => {
      const req = new EventEmitter()
      return Object.assign(req, {
        end(body?: string) {
          calls.push({ options, body })
          if (!reply) {
            options.signal?.addEventListener('abort', () =>
              req.emit('error', new Error('Cancelled')),
            )
            return
          }
          const res = Object.assign(Readable.from([Buffer.from(JSON.stringify(reply.body))]), {
            statusCode: reply.status ?? 200,
            headers: { 'content-type': 'application/json', location: 'https://redirect.invalid' },
            complete: !reply.incomplete,
          })
          callback(res as IncomingMessage)
        },
      })
    },
  )
  let port = 0
  const server = createServer(async (req, res) => {
    try {
      await provider.handle(protect(req, res, port), req, res)
    } catch (e) {
      if (e instanceof RequestError) respond(res, { error: e.message }, e.status)
      else respond(res, {}, 500)
    }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const bound = server.address()
  assert.ok(bound && typeof bound === 'object')
  port = bound.port
  t.after(async () => {
    provider.close()
    server.closeAllConnections()
    server.close()
    await once(server, 'close')
  })
  const post = async (data: unknown, headers: Record<string, string> = {}) => {
    const res = await fetch('http://127.0.0.1:' + port + '/api/providers/read', {
      method: 'POST',
      headers: { 'X-Ensay': '1', 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(data),
    })
    return { status: res.status, body: await res.json() }
  }
  return {
    provider,
    calls,
    dns,
    post,
    set: (r: Reply) => {
      reply = r
    },
    privateAddress: () => {
      address = '10.0.0.1'
    },
  }
}
test('provider fixture constrains Shopify query and isolates GitHub metadata credentials', async (t) => {
  const f = await fixture(t)
  f.set({
    body: {
      data: {
        shop: {
          myshopifyDomain: shop,
          primaryDomain: { host: 'shop.example.com' },
          sensitive: token,
        },
      },
    },
  })
  assert.deepEqual(await f.post(shopify), {
    status: 200,
    body: { provider: 'shopify', shop, domain: 'shop.example.com' },
  })
  const first = f.calls[0]
  assert.equal(first.options.method, 'POST')
  assert.equal(first.options.path, '/admin/api/2026-07/graphql.json')
  assert.deepEqual(JSON.parse(first.body!), {
    query: 'query EnsayShop { shop { myshopifyDomain primaryDomain { host } } }',
  })
  assert.equal((first.options.headers as Record<string, string>)['X-Shopify-Access-Token'], token)
  for (const authenticated of [true, false]) {
    const info = { full_name: 'Example/Demo', private: authenticated, archived: false }
    f.set({ body: { ...info, secret: githubToken } })
    const r = await f.post({
      ...github,
      target: 'https://github.com/Example/Demo/',
      ...(authenticated && { token: githubToken }),
    })
    assert.deepEqual(r, {
      status: 200,
      body: {
        provider: 'github',
        repository: 'example/demo',
        private: authenticated,
        archived: false,
      },
    })
    const { options, body } = f.calls.at(-1)!
    assert.equal(options.method, 'GET')
    assert.equal(options.path, '/repos/example/demo')
    assert.equal(body, undefined)
    const headers = options.headers as Record<string, string>
    assert.equal(headers.Authorization, authenticated ? 'Bearer ' + githubToken : undefined)
    assert.equal(headers['X-Shopify-Access-Token'], undefined)
  }
  assert.deepEqual(f.dns, [shop + '.', 'api.github.com.', 'api.github.com.'])
  for (const { options } of f.calls) {
    assert.equal(options.hostname, '1.1.1.1')
    assert.equal(options.servername, (options.headers as Record<string, string>).Host)
    assert.equal(options.agent, false)
    assert.equal(options.rejectUnauthorized, true)
  }
})
test('provider fixture rejects target confusion, token mix-ups, private routes, redirects and unsafe metadata', async (t) => {
  const f = await fixture(t)
  assert.equal((await f.post(shopify, { Origin: 'https://example.invalid' })).status, 403)
  for (const data of [
    { ...shopify, target: shop + '.example.org' },
    { ...shopify, target: shop + '/admin' },
    { ...shopify, token: githubToken },
    { ...shopify, query: 'mutation' },
    { ...github, target: 'owner/..' },
    { ...github, target: 'owner/' + githubToken },
    { ...github, token },
    { ...github, target: 'user@github.com:443/name' },
  ]) {
    const res = await f.post(data)
    assert.equal(res.status, 400)
    assert.ok(!JSON.stringify(res).includes(token))
  }
  assert.equal(f.dns.length, 0)
  for (const reply of [
    { status: 302, body: { secret: token } },
    { body: { errors: [{ message: token }] } },
    {
      body: {
        data: {
          shop: { myshopifyDomain: 'other.myshopify.com', primaryDomain: { host: 'example.com' } },
        },
      },
    },
    {
      body: { data: { shop: { myshopifyDomain: shop, primaryDomain: { host: 'example.com' } } } },
      incomplete: true,
    },
    { body: { ignored: 'a'.repeat(65536) } },
  ]) {
    f.set(reply)
    const res = await f.post(shopify)
    assert.equal(res.status, 502)
    assert.ok(!JSON.stringify(res).includes(token))
  }
  f.privateAddress()
  assert.equal((await f.post(github)).status, 502)
  assert.equal(f.calls.length, 5)
})
test('provider fixture stops outstanding work and enforces one request at a time', async (t) => {
  const f = await fixture(t)
  const first = f.post(github)
  for (let n = 0; n < 100 && !f.calls.length; n++)
    await new Promise((resolve) => setTimeout(resolve, 5))
  assert.equal(f.provider.busy, true)
  assert.equal((await f.post(github)).status, 409)
  f.provider.close()
  assert.equal((await first).status, 502)
  assert.equal(f.calls[0].options.signal?.aborted, true)
  assert.equal(f.provider.busy, false)
})
