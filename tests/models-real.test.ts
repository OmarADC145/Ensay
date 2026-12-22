import { strict as assert } from 'node:assert'
import test from 'node:test'
import { once } from 'node:events'
import { createServer, type RequestListener } from 'node:http'
import { modelBusy, models } from '../apps/server/models.ts'
import { RequestError } from '../apps/server/http.ts'
import { explain, intentFor } from '../packages/model-adapters/index.ts'
import { ollama } from '../packages/model-adapters/ollama.ts'
import record from '../packages/model-adapters/evaluation.json' with { type: 'json' }
import { defaultFlow, localScenario, type Run } from '../packages/protocol/index.ts'

test('recorded offline ONNX measurements use a fixed denominator, including invalid outputs', () => {
  const [freeIntents, freeActions, intents, actions] = record.cases
  assert.equal(record.sha256['model.onnx'].length, 64)
  for (const run of record.cases) {
    assert.equal(run.count, run.trials.length)
    assert.equal(run.valid, run.trials.filter((t) => t.valid).length)
    assert.equal(run.correct, run.trials.filter((t) => t.choice === t.expected).length)
  }
  assert.deepEqual(
    intents.trials.map((t) => t.input),
    freeIntents.trials.map((t) => t.input),
  )
  assert.deepEqual(
    actions.trials.map((t) => t.input),
    freeActions.trials.map((t) => t.input),
  )
  assert.equal(
    intents.trials.filter(
      (t) => 'question' in t.input && intentFor(t.input.question) === t.expected,
    ).length,
    8,
  )
  assert.equal(intents.correct, 3)
  assert.ok(actions.trials.every((t) => t.choice === 'A'))
})

test('evidence assistant distinguishes local traffic, revisions and flow changes', () => {
  const run: Run = {
    id: 'one',
    projectId: 'p',
    scenario: localScenario(defaultFlow),
    flow: defaultFlow,
    browser: 'Chromium',
    target: { port: 4096, revision: 'baseline', screenshots: false },
    engine: 'local',
    version: 1,
    fixed: false,
    environment: {
      platform: 'linux',
      arch: 'x64',
      node: process.version,
      runner: '2.0',
      lowResource: false,
      commit: null,
    },
    duration: 32,
    started: 800,
    status: 'passed',
    findings: [],
    samples: [{ ms: 11, ok: true, latency: 11 }],
    events: [{ ms: 11, kind: 'network', outcome: 'ok', message: 'GET document → 200' }],
  }
  const alternative = { ...run, id: 'two', target: { ...run.target!, revision: 'patch' } }
  const latency = explain(run, 'How slow?')
  assert.match(latency.answer, /1\/1 successful local GET requests/)
  assert.deepEqual(latency.events, [0])
  assert.doesNotMatch(latency.answer, /stock|lab endpoint/)
  assert.match(explain(run, 'How to replay?').answer, /ownership marker.*5 nodes/)
  assert.match(explain(alternative, 'Compare', run).answer, /revision changed/)
  assert.match(
    explain({ ...alternative, flow: { ...defaultFlow, patience: 3000 } }, 'Compare', run).answer,
    /differ \(flow\)/,
  )
})

async function loopback(listener: RequestListener, work: (port: number) => Promise<void>) {
  const server = createServer(listener)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    const addr = server.address()
    assert.ok(addr && typeof addr !== 'string')
    await work(addr.port)
  } finally {
    server.closeAllConnections()
    server.close()
  }
}
test('dashboard model routes cannot accept a destination, question, script or model path', async () => {
  await loopback(
    (req, res) => {
      void models(req.url ?? '', req, res).catch((err) =>
        res.writeHead(err instanceof RequestError ? err.status : 500).end(),
      )
    },
    async (port) => {
      for (const [url, body] of [
        ['/api/models', { url: 'https://example.invalid' }],
        ['/api/models/probe', { tag: 'ok:v1', question: 'app content' }],
        ['/api/models/probe', { tag: 'ok:v1', script: 'ignored' }],
        ['/api/models/probe', { tag: '../path' }],
      ] as const) {
        const result = await fetch('http://127.0.0.1:' + port + url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
        assert.equal(result.status, 400)
        assert.equal(modelBusy(), false)
      }
    },
  )
})

test('local-only provider reports eligible tags with sizes and refuses an oversized generation', async () => {
  let generated = 0
  await loopback(
    (req, res) => {
      if (req.url === '/api/status') res.end(JSON.stringify({ cloud: { disabled: true } }))
      else if (req.url === '/api/tags')
        res.end(
          JSON.stringify({
            models: [
              { name: 'small:v1', size: 20 },
              { name: 'large:v1', size: 300 },
              { name: '../remote:v1', size: 20 },
              { name: 'private.example/test:v1', size: 20 },
              { name: 'local:online', size: 10, remote_model: 'cloud-model' },
            ],
          }),
        )
      else {
        generated++
        res.end(JSON.stringify({ done: true, response: '{"intent":"replay"}' }))
      }
    },
    async (port) => {
      const provider = ollama('large:v1', port, 100)
      const signal = AbortSignal.timeout(3000)
      assert.deepEqual(await provider.list(signal), [
        { name: 'small:v1', size: 20 },
        { name: 'large:v1', size: 300 },
      ])
      assert.deepEqual(await provider.models(signal), ['small:v1'])
      await assert.rejects(provider.classify('How do I reproduce?', signal))
      assert.equal(generated, 0)
    },
  )
})
