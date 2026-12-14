import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer, type RequestListener } from 'node:http'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { start } from '../apps/server/index.ts'
import { LabClient } from '../packages/cli/client.ts'
import { accepts, browserOrigin, transport } from '../packages/runner/boundary.ts'
import { defaultFlow, localScenario, flowSchema, targetSchema } from '../packages/protocol/index.ts'

async function serve(handler: RequestListener) {
  const server = createServer(handler)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const info = server.address()
  assert(info && typeof info !== 'string')
  return {
    port: info.port,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve())
        server.closeAllConnections()
      }),
  }
}

test('bounded program and transport accept only the synthetic origin and configured GET paths', () => {
  assert(accepts(browserOrigin + '/style.css', 'GET'))
  for (const path of ['//x', '/.env', '/a/../', '/x?y', '/a%20b', '/.well-known/ensay', '/x#z']) {
    assert(!accepts(browserOrigin + path, 'GET'))
    assert(
      !flowSchema.safeParse({
        ...defaultFlow,
        nodes: [{ id: 'open', op: 'visit', path }, defaultFlow.nodes.at(-1)],
      }).success,
    )
  }
  assert(!accepts(browserOrigin + '/', 'POST'))
  assert(!accepts('http://localhost:4173/', 'GET'))
  for (const port of [0, 80, 65536, '4173'])
    assert(!targetSchema.safeParse({ port, revision: 'v1', screenshots: false }).success)
})

test('redirects, oversized responses and cancelled requests stop at the assigned port', async (t) => {
  let followed = 0
  const other = await serve((_req, res) => {
    followed++
    res.end()
  })
  t.after(other.close)
  const site = await serve((req, res) => {
    if (req.url === '/large') res.writeHead(200, { 'Content-Length': 3000000 })
    else res.writeHead(302, { Location: 'http://127.0.0.1:' + other.port + '/' })
    res.end()
  })
  t.after(site.close)
  const stop = new AbortController()
  const send = transport({ port: site.port, revision: 'r1', screenshots: false }, stop.signal, true)
  for (const path of ['/', '/large']) await assert.rejects(send(browserOrigin + path, 'GET'))
  stop.abort()
  await assert.rejects(send(browserOrigin + '/', 'GET'))
  assert.equal(followed, 0)
})

test('local authority survives restart, rejects drift and stops without navigating when revoked', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'ensay-auth-'))
  let app = await start(0, dir)
  let client = new LabClient(new URL(app.url).port)
  let marker = ''
  let visits = 0
  const site = await serve((req, res) => {
    if (req.url === '/.well-known/ensay') return res.end(marker)
    visits++
    res.end()
  })
  t.after(async () => {
    await app.close()
    await site.close()
    await rm(dir, { recursive: true, force: true })
  })
  const { id } = await client.create('Isolation')
  const target = { port: site.port, revision: 'first', screenshots: false }
  const { token } = await client.challenge(id)
  await assert.rejects(client.connect(id, target))
  marker = token
  await client.connect(id, target)
  assert(!JSON.stringify(await client.state()).includes(marker))
  await app.close()
  app = await start(0, dir)
  client = new LabClient(new URL(app.url).port)
  assert((await client.health(id)).ok)
  const input = {
    projectId: id,
    scenario: localScenario(defaultFlow),
    engine: 'local' as const,
    flow: defaultFlow,
  }
  await assert.rejects(client.run({ ...input, expectedTarget: { ...target, revision: 'next' } }))
  await assert.rejects(client.run({ ...input, engine: 'load' }))
  marker = ''
  await assert.rejects(client.health(id))
  assert.equal((await client.run(input)).status, 'inconclusive')
  assert.equal(visits, 0)
})

test('an emergency stop aborts a pending document request and releases the local scheduler', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'ensay-stop-'))
  const app = await start(0, dir)
  const client = new LabClient(new URL(app.url).port)
  const { id } = await client.create('Cancellation')
  const { token } = await client.challenge(id)
  let reached!: () => void
  const pending = new Promise<void>((resolve) => {
    reached = resolve
  })
  const site = await serve((req, res) => {
    if (req.url === '/.well-known/ensay') return res.end(token)
    reached()
  })
  t.after(async () => {
    await app.close()
    await site.close()
    await rm(dir, { recursive: true, force: true })
  })
  await client.connect(id, { port: site.port, revision: 'one', screenshots: false })
  const result = client.run({
    projectId: id,
    scenario: localScenario(defaultFlow),
    engine: 'local',
    flow: defaultFlow,
  })
  await Promise.race([
    pending,
    result.then(() => {
      throw Error('Browser never reached the pending request')
    }),
  ])
  const response = await fetch(app.url + '/api/cancel', {
    method: 'POST',
    headers: { 'X-Ensay': '1', 'Content-Type': 'application/json' },
    body: '{}',
  })
  assert.equal(response.status, 202)
  assert.equal((await result).status, 'cancelled')
  assert((await client.health(id)).ok)
})

test('static inspection disables app scripts and refuses interactive nodes', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'ensay-static-'))
  const app = await start(0, dir)
  const client = new LabClient(new URL(app.url).port)
  const { id } = await client.create('Static')
  const { token } = await client.challenge(id)
  let scripts = 0
  const site = await serve((req, res) => {
    if (req.url === '/.well-known/ensay') return res.end(token)
    if (req.url === '/main.js') {
      scripts++
      return res.end('document.title="Changed"')
    }
    res
      .writeHead(200, { 'Content-Type': 'text/html' })
      .end(
        '<!doctype html><html lang="en"><title>Static</title><main><h1 data-testid="ready">Static</h1></main><script src="/main.js"></script></html>',
      )
  })
  t.after(async () => {
    await app.close()
    await site.close()
    await rm(dir, { recursive: true, force: true })
  })
  const target = { scope: 'inspect' as const, revision: 'a', port: site.port, screenshots: false }
  const project = await client.connect(id, target)
  const flow = project.flow!
  const input = {
    projectId: id,
    scenario: localScenario(flow),
    flow,
    expectedTarget: target,
    engine: 'local' as const,
  }
  await assert.rejects(client.run({ ...input, flow: defaultFlow }), /permissions/)
  const run = await client.run(input)
  assert.equal(run.status, 'passed', JSON.stringify(run.events.map((e) => e.message)))
  assert.equal(scripts, 0)
})
