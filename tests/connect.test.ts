import assert from 'node:assert/strict'
import test from 'node:test'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { recheck } from '../packages/protocol/connect.ts'
import { inspectWebsite } from '../packages/runner/inspect.ts'
import { pageTransport, routable, website } from '../packages/runner/public-https.ts'
import { start } from '../apps/server/index.ts'
import { publicFixture } from './connect-fixture.ts'

const url = 'https://store.example.org'
test('Connect restricts public HTTPS to ordinary hostnames, paths and globally routed IPv4', () => {
  for (const bad of [
    'http://store.example.org',
    'localhost',
    'example.org:3000',
    '127.1',
    '[::1]',
    '0x7f000001',
    'local.internal',
    'store.example.org/?key=x',
    'a@store.example.org',
    'store.example.org/cart/add',
    'store.example.org/../checkout',
    'store.example.org/%2E',
    '//private.example.org',
  ])
    assert.throws(() => website(bad), bad)
  for (const ip of [
    '127.0.0.1',
    '169.254.169.254',
    '0.0.0.0',
    '192.0.2.4',
    '192.168.1.1',
    '172.16.0.1',
    '10.0.0.8',
    '100.64.0.1',
    '224.0.0.8',
    '198.19.1.2',
    '::ffff:127.0.0.1',
  ])
    assert.equal(routable(ip), false, ip)
  assert.equal(website('store.example.org').href, url + '/')
})
test('Connect pins HTTPS, stops on private DNS answers, blocks redirect changes and large bodies', async (t) => {
  const f = publicFixture(t)
  const transport = pageTransport(t.signal)
  f.addresses.push('10.1.1.1')
  await assert.rejects(transport.document(url, false), /public/)
  assert.equal(f.calls.length, 0)
  f.addresses.pop()
  await assert.rejects(transport.document(url + '/leave', false), /another domain/)
  assert.equal(f.calls.length, 1)
  const req = f.calls[0]
  assert.equal(req.hostname, '93.184.216.34')
  assert.equal(req.servername, 'store.example.org')
  assert.equal(req.rejectUnauthorized, true)
  assert.equal(req.agent, false)
  assert.deepEqual(Object.keys(req.headers ?? {}).sort(), [
    'Accept',
    'Accept-Encoding',
    'Host',
    'User-Agent',
  ])
  await assert.rejects(transport.document(url + '/loop', false), /limit/)
  await assert.rejects(transport.document(url + '/large', false), /size limit/)
  assert.equal((await transport.document(url + '/canonical', false)).redirects, 1)
  f.addresses = ['192.168.1.1']
  await assert.rejects(transport.asset(website(url), '/about', 'link'), /public/)
  await assert.rejects(transport.document(url, false), /budget/)
})
test('Offline inspection omits scripts, reports layout and axe, caps public links and distinguishes unknown from broken', async (t) => {
  const f = publicFixture(t)
  const report = await inspectWebsite(url, 'links', t.signal)
  assert.equal(report.platform, 'Shopify')
  assert.deepEqual(
    report.layout?.map((v) => v.overflow),
    [160, 0],
  )
  assert.ok(report.issues?.some((v) => v.id === 'html-has-lang'))
  assert.ok(report.issues?.some((v) => v.id === 'image-alt'))
  assert.equal(JSON.stringify(report).includes('private-canary'), false)
  assert.deepEqual(
    report.links?.map((x) => x.status),
    [200, 404, 405, 200],
  )
  assert.deepEqual(
    f.calls.map((r) => [r.method, r.path]),
    [
      ['GET', '/'],
      ['GET', '/theme.css?v=1'],
      ['HEAD', '/collections/travel'],
      ['HEAD', '/products/archived'],
      ['HEAD', '/contact'],
      ['HEAD', '/about'],
    ],
  )
})
test('Connect: JSON metadata only, cancellation, DNS TXT scope, one-time challenge and request budget', async (t) => {
  const f = publicFixture(t)
  const dir = await mkdtemp(join(tmpdir(), 'ensay-connect-'))
  const app = await start(0, dir)
  t.after(async () => {
    await app.close()
    await rm(dir, { recursive: true, force: true })
  })
  const post = (op: string, data: object) =>
    fetch(app.url + '/api/connect/' + op, {
      method: 'POST',
      headers: { 'X-Ensay': '1', 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
  const id = randomUUID()
  const api = await post('inspect', { id: randomUUID(), url: url + '/wp-json/', mode: 'json' })
  const result = await api.json()
  assert.deepEqual(result.json, { entries: 2, shape: 'object' })
  assert.equal(result.platform, 'WordPress')
  assert.ok(!JSON.stringify(result).includes('private-canary'))
  const inspect = { id, mode: 'page', url: url + '/slow' }
  assert.equal((await post('inspect', { ...inspect, method: 'POST' })).status, 400)
  const pending = post('inspect', inspect)
  await t.waitFor(() => assert.equal(f.calls.at(-1)?.path, '/slow'))
  assert.equal((await post('inspect', inspect)).status, 409)
  assert.equal((await post('progress', { id: randomUUID() })).status, 409)
  const progress = await (await post('progress', { id })).json()
  assert.match(progress.stage, /public response/)
  assert.ok(progress.elapsedMs >= 0)
  assert.equal((await post('stop', { id: randomUUID() })).status, 409)
  assert.equal((await post('stop', { id })).status, 200)
  assert.equal((await pending).status, 408)
  assert.equal((await post('inspect', inspect)).status, 409)
  assert.equal(f.calls.filter((request) => request.path === '/slow').length, 1)
  const record = await (await post('challenge', { url })).json()
  assert.equal(record.name, '_ensay.store.example.org')
  assert.equal((await post('verify', { url: 'else.example.org' })).status, 400)
  assert.equal((await (await post('verify', { url })).json()).verified, false)
  f.txt = [[record.value.slice(0, 10), record.value.slice(10)]]
  assert.equal((await (await post('verify', { url })).json()).verified, true)
  assert.equal(f.txtQuery, record.name + '.')
  assert.equal((await post('verify', { url })).status, 400)
  assert.equal((await post('inspect', inspect)).status, 429)
})

test('Recheck needs the same final page, mode and explicit pass for a previously failing rule', async (t) => {
  const f = publicFixture(t)
  const original = f.html
  const before = await inspectWebsite(url, 'page', t.signal)
  f.html =
    '<!doctype html><html lang="en"><head><title>Test</title></head><body><h1>Heading</h1></body></html>'
  const changedResources = await inspectWebsite(url, 'page', t.signal)
  assert.equal(recheck(before, changedResources).comparison?.comparable, false)
  f.html = original.replace('<html>', '<html lang="en">').replace('<img src="/private.jpg">', '')
  const after = await inspectWebsite(url, 'page', t.signal)
  const result = recheck(before, after)
  assert.equal(
    result.comparison?.rules.find((r) => r.id === 'html-has-lang')?.outcome,
    'Passed on recheck',
  )
  assert.equal(result.comparison?.rules.find((r) => r.id === 'image-alt')?.outcome, 'Unconfirmed')
  assert.ok(recheck(before, before).comparison?.rules.every((r) => r.outcome === 'Still observed'))
  const other = await inspectWebsite(url + '/pages/different', 'page', t.signal)
  for (const changed of [
    other,
    { ...after, limited: true },
    { ...after, redirects: 1 },
    { ...after, layout: [] },
    { ...after, styles: 0 },
    { ...after, mode: 'links' as const },
    { ...after, passed: undefined },
  ]) {
    assert.ok(recheck(before, changed).comparison?.rules.every((r) => r.outcome === 'Unconfirmed'))
  }
})

test('HTTP 200 gates and script shells cannot return an ordinary report or trigger link checks', async (t) => {
  const site = publicFixture(t)
  for (const [path, pattern] of [
    ['/gated', /Redirect blocked/],
    ['/limited', /429/],
    ['/locked', /403/],
  ] as const) {
    await assert.rejects(inspectWebsite(url + path, 'page', t.signal), pattern)
  }
  for (const [html, pattern] of [
    ['<form><input type="password"></form><a href="/help">Help</a>', /password/],
    ['<title>Access denied</title><a href="/docs">Docs</a>', /challenge/],
    ['<div id="app"></div><script src="/app.js"></script>', /No readable/],
    ['<main>Loading…</main>', /No readable/],
  ] as const) {
    site.html = html
    await assert.rejects(inspectWebsite(url, 'links', t.signal), pattern)
  }
  assert.equal(site.calls.length, 7)
  site.html = '<script>0</script><h1>Welcome</h1>'
  const partial = await inspectWebsite(url, 'page', t.signal)
  assert.equal(partial.limited, true)
  assert.equal(recheck(partial, partial).comparison?.comparable, false)
})
