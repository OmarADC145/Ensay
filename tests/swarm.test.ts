import assert from 'node:assert/strict'
import test from 'node:test'
import { publicFixture } from './connect-fixture.ts'
import { inspectWebsite } from '../packages/runner/inspect.ts'
import { capacity } from '../packages/runner/swarm.ts'
import { observe, texts } from '../packages/model-adapters/guidance.ts'
import { agents } from '../packages/protocol/swarm.ts'

test('agent limits adapt to CPU, memory and user limits', () => {
  assert.equal(capacity('off'), 0)
  assert.equal(capacity('eco', 32, 10e9), 1)
  assert.equal(capacity('auto', 8, 500e6), 1)
  assert.equal(capacity('auto', 1, 8e9), 1)
  if (process.env.ENSAY_LOW_RESOURCE !== '1') {
    assert.equal(capacity('auto', 8, 1e9), 2)
    assert.equal(capacity('auto', 8, 4e9), 3)
  }
})
test('independent browser agents exercise a static app without forwarding input or requesting more resources', async (t) => {
  const site = publicFixture(t)
  site.html =
    '<html lang="en"><title>Test</title><style>body{margin:0;min-width:450px}button{height:15px}p{height:1em;overflow:hidden;width:90px}</style><h1>Store</h1><button>Open</button><p>Long text for the private canary sample.</p><script>fetch("/private")</script>'
  const report = await inspectWebsite(
    'store.example.org',
    'page',
    t.signal,
    undefined,
    undefined,
    'auto',
  )
  const team = report.swarm!
  assert.deepEqual(
    team.agents.map((a) => a.agent),
    agents,
  )
  assert.equal(team.peak, team.parallelism)
  assert(team.agents.every((a) => a.endMs! >= a.startMs && a.state !== 'running'))
  assert.equal(team.agents[0].checks[0].value, 130)
  assert.equal(team.agents[0].checks[1].value, 1)
  assert.equal(team.agents[1].checks[0].sample, 1)
  assert(team.agents[2].checks.some((c) => c.test === 'clip' && c.value > 0))
  const target = { kind: 'page', group: 'swarm', report: crypto.randomUUID(), index: 1 } as const
  report.inspectionId = target.report
  const evidence = observe(target, [], report)!
  assert.equal(evidence.topic, 'tap')
  assert(!texts(evidence).join().includes('store.example.org'))
  assert.equal(observe({ ...target, index: 20 }, [], report), undefined)
  assert.equal(site.calls.length, 1)
  assert.equal(report.requests, 1)
  assert(!JSON.stringify(report).includes('canary'))
})
test('cancelling a swarm stops outstanding contexts and keeps destinations fixed', async (t) => {
  const site = publicFixture(t)
  const controller = new AbortController()
  await assert.rejects(
    inspectWebsite(
      'store.example.org',
      'page',
      controller.signal,
      undefined,
      undefined,
      'auto',
      () => controller.abort(),
    ),
  )
  assert.equal(site.calls.length, 2)
})
