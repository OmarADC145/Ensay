import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { createServer, type RequestListener } from 'node:http'
import { randomUUID } from 'node:crypto'
import { promisify } from 'node:util'
import { execFile } from 'node:child_process'
import { explain } from '../packages/model-adapters/index.ts'
import { ollama } from '../packages/model-adapters/ollama.ts'
import { checkout, type Run } from '../packages/protocol/index.ts'

const failed: Run = {
  version: 1,
  id: randomUUID(),
  projectId: randomUUID(),
  fixed: false,
  scenario: checkout,
  engine: 'journey',
  started: 0,
  duration: 4,
  status: 'failed',
  browser: 'test',
  events: [
    { kind: 'network', message: 'POST /api/orders 422', ms: 1, outcome: 'error' },
    { kind: 'check', message: 'No receipt', ms: 2, outcome: 'error' },
  ],
  findings: [
    {
      id: 'style',
      engine: 'Accessibility',
      severity: 'low',
      title: 'Style',
      detail: 'contrast',
      advice: 'Check colors.',
      event: 0,
    },
    {
      id: 'contract',
      engine: 'Integrity',
      severity: 'high',
      title: 'Request failed',
      detail: 'Expected 201.',
      advice: 'Check the SKU.',
      event: 1,
    },
  ],
  samples: [
    { ms: 0, latency: 11, ok: true },
    { ms: 1, latency: 92, ok: false },
  ],
}
test('answers prioritize severity with unique zero-based event references', () => {
  assert.match(explain(failed, '¿Por qué falló?').answer, /Expected 201/)
  const advice = explain(failed, 'What should I fix first?')
  assert.match(advice.answer, /Check the SKU/)
  assert.deepEqual(advice.events, [1, 0])
  assert.match(explain(failed, 'Reproduce this').answer, /original.*Desktop.*seed 42/)
  assert.match(explain(failed, 'How slow?').answer, /1\/2.*p95 92.0 ms/)
  assert.equal(failed.findings[0].id, 'style')
})
test('comparisons require recorded conditions and terminal verdicts', () => {
  const other: Run = {
    ...failed,
    id: randomUUID(),
    status: 'passed',
    fixed: true,
    findings: [],
    events: [],
  }
  assert.match(
    explain(other, 'What changed?', failed).answer,
    /failed → passed.*patched.*cannot establish causation/,
  )
  assert.match(
    explain(other, 'compare', { ...failed, scenario: { ...checkout, seed: 24 } }).answer,
    /differ \(seed\)/,
  )
  assert.match(explain(other, 'compare', { ...failed, status: 'cancelled' }).answer, /must finish/)
  assert.match(
    explain(other, 'compare', { ...failed, projectId: 'elsewhere' }).answer,
    /Select another/,
  )
  assert.deepEqual(explain(other, 'Why did this fail?').events, [])
  assert.match(explain(other, 'Why did this fail?').answer, /passed/)
})
test('partial runs and unrelated questions do not produce invented diagnoses', () => {
  const partial: Run = { ...failed, status: 'inconclusive', events: [], findings: [], samples: [] }
  assert.match(explain(partial, 'Why').answer, /no complete verdict/)
  assert.match(explain(partial, 'p95').answer, /unavailable/)
  assert.match(explain(partial, 'run a script').answer, /Ask about/)
})

async function fixture(t: TestContext, listener: RequestListener) {
  const server = createServer(listener)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  return address.port
}

test('Ollama receives only a redacted question and returns one validated intent', async (t) => {
  const received: string[] = []
  let response = JSON.stringify({ intent: 'fix' })
  const port = await fixture(t, async (req, res) => {
    if (req.url === '/api/status') res.end(JSON.stringify({ cloud: { disabled: true } }))
    else if (req.url === '/api/tags')
      res.end(
        JSON.stringify({
          models: [
            { name: 'local:v1', size: 4 },
            { name: 'aliased:v1', size: 3, remote_host: 'elsewhere' },
            { name: 'model:cloud', size: 0 },
          ],
        }),
      )
    else if (req.url === '/api/generate') {
      let text = ''
      for await (const chunk of req) text += chunk
      received.push(text)
      res.end(JSON.stringify({ done: true, response, eval_count: 6 }))
    } else res.writeHead(400).end()
  })
  const adapter = ollama('local:v1', port)
  const s = AbortSignal.timeout(5000)
  assert.deepEqual(await adapter.models(s), ['local:v1'])
  const result = await adapter.classify('What next? token=private-data', s)
  assert.equal(result.intent, 'fix')
  assert.equal(result.outputTokens, 6)
  assert.equal(JSON.parse(received[0]).options.num_predict, 32)
  assert.doesNotMatch(received[0], /private-data/)
  await assert.rejects(ollama('aliased:v1', port).classify('why', s))
  await assert.rejects(adapter.classify('why', AbortSignal.abort()))
  assert.equal(received.length, 1)
  response = JSON.stringify({ intent: 'fix', runCommand: 'ignored' })
  await assert.rejects(adapter.classify('why', s))
  response = JSON.stringify({ intent: 'execute' })
  await assert.rejects(adapter.classify('why', s))
})

test('Ollama rejects cloud capability, redirects, oversized responses and timeouts', async (t) => {
  const requests: string[] = []
  const port = await fixture(t, (req, res) => {
    requests.push(req.url ?? '')
    if (requests.length === 1) res.end(JSON.stringify({ cloud: { disabled: false } }))
    if (requests.length === 2) res.writeHead(302, { location: '/api/tags' }).end()
    if (requests.length === 3) res.end(' '.repeat(300_000))
  })
  const adapter = ollama('local:v1', port)
  for (let i = 0; i < 3; i++)
    await assert.rejects(adapter.classify('why', AbortSignal.timeout(2000)))
  await assert.rejects(adapter.classify('why', AbortSignal.timeout(50)), { name: 'AbortError' })
  assert.ok(requests.every((p) => p === '/api/status'))
})

test('question CLI reads the validated state from loopback and filters by full ID', async (t) => {
  const port = await fixture(t, (req, res) => {
    if (req.url === '/api/state' && req.headers['x-ensay'] === '1')
      res.end(JSON.stringify({ runs: [{ status: 'running' }, failed] }))
    else res.writeHead(400).end()
  })
  const { stdout } = await promisify(execFile)(
    process.execPath,
    ['packages/model-adapters/ask.ts', '--run', failed.id, 'why'],
    { env: { ...process.env, ENSAY_PORT: String(port) } },
  )
  const reply = JSON.parse(stdout)
  assert.equal(reply.source, 'rules')
  assert.equal(reply.events[0].index, 1)
  assert.equal(reply.run, failed.id)
})
