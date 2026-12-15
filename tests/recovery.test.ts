import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { channel } from 'node:diagnostics_channel'
import type { IncomingMessage, Server, ServerResponse } from 'node:http'
import { test, type TestContext } from 'node:test'
import { rehearse } from '../packages/runner/recovery.ts'

const small = { requests: 6, concurrency: 1 }
const signal = new AbortController().signal

// Observe and perturb the disposable HTTP exchange without adding test modes to the runner.
type Exchange = { request: IncomingMessage; response: ServerResponse; server: Server }
function observe(t: TestContext, visit: (exchange: Exchange) => void) {
  const started = channel('http.server.request.start')
  const listener = (message: unknown) => visit(message as Exchange)
  started.subscribe(listener)
  t.after(() => {
    started.unsubscribe(listener)
  })
}

test('bounded recovery observes the complete HTTP sequence and checks the same header twice', async (t) => {
  const seen: Exchange[] = []
  observe(t, (exchange) => seen.push(exchange))
  const result = await rehearse({ requests: 14, concurrency: 4 }, signal)
  assert.equal(result.status, 'completed')
  assert.equal(seen.length, 14)
  for (const { request, server } of seen) {
    assert.equal(server.listening, false)
    assert.equal(request.method, 'GET')
    assert.equal(request.url, '/api/stock')
    assert.match(request.headers.host ?? '', /^127\.0\.0\.1:\d+$/)
    assert.ok(!JSON.stringify(result).includes(String(request.headers['x-ensay-job'])))
  }
  assert.deepEqual(
    result.phases.map((p) => [p.name, p.completed, p.httpStatus, p.errors, p.errorRate]),
    [
      ['baseline', 4, 200, 0, 0],
      ['outage', 6, 503, 6, 1],
      ['recovery', 4, 200, 0, 0],
    ],
  )
  for (const phase of result.phases) {
    assert.ok(phase.p50Ms > 0 && phase.p50Ms <= phase.p95Ms && phase.p95Ms <= phase.p99Ms)
    assert.equal(phase.peakConcurrency, result.effectiveConcurrency)
    assert.ok(phase.requestsPerSecond > 0)
  }
  assert.equal(result.recovered, true)
  assert.ok(result.recoveryMs && result.recoveryMs <= result.phases[2].durationMs)
  assert.ok(result.resources.peakRssBytes > 0 && result.resources.cpuMs >= 0)
  assert.equal(result.policy.before, 'missing')
  assert.equal(result.policy.after, 'nosniff')
  assert.equal(result.policy.verified, true)
})

test('a header already present on part of the baseline prevents repair verification', async (t) => {
  let count = 0
  observe(t, ({ response }) => {
    if (++count === 1) response.setHeader('X-Content-Type-Options', 'nosniff')
  })
  const result = await rehearse(small, signal)
  assert.equal(result.status, 'inconclusive')
  assert.equal(result.recovered, true)
  assert.equal(result.policy.before, 'other')
  assert.equal(result.policy.verified, false)
})

test('a wrong status after restoration prevents both verdicts despite the corrected header', async (t) => {
  let count = 0
  observe(t, ({ response }) => {
    if (++count === 6) response.statusCode = 503
  })
  const result = await rehearse(small, signal)
  assert.equal(result.status, 'inconclusive')
  assert.equal(result.recovered, false)
  assert.equal(result.recoveryMs, null)
  assert.equal(result.policy.after, 'nosniff')
  assert.equal(result.policy.verified, false)
})

test('an unexpected outage response prevents a recovery claim even when the header is repaired', async (t) => {
  let count = 0
  observe(t, ({ request }) => {
    // Trigger the mock's own rejection path for one of the outage reads.
    if (++count === 3) delete request.headers['x-ensay-job']
  })
  const result = await rehearse(small, signal)
  assert.equal(result.phases[1].unavailable, 1)
  assert.equal(result.phases[1].httpStatus, null)
  assert.equal(result.status, 'inconclusive')
  assert.equal(result.recovered, false)
  assert.equal(result.recoveryMs, null)
  assert.equal(result.policy.verified, true)
})

test('cancelling in flight closes the listener, rejects overlap and releases the next job', async (t) => {
  const controller = new AbortController()
  const servers = new Set<Server>()
  observe(t, ({ server }) => {
    servers.add(server)
    controller.abort()
  })
  const running = rehearse({ requests: 96, concurrency: 4 }, controller.signal)
  await assert.rejects(rehearse(small, signal), /already running/)
  await assert.rejects(running, { name: 'AbortError' })
  assert.equal(servers.size, 1)
  assert.ok([...servers].every((server) => !server.listening))
  await assert.rejects(rehearse(small, controller.signal), { name: 'AbortError' })
  assert.equal((await rehearse(small, signal)).status, 'completed')
  assert.equal(servers.size, 2)
})

test('resource limits reduce concurrency or stop before opening a listener', async (t) => {
  const memory = t.mock.method(process, 'availableMemory', () => 32 * 1024 ** 2)
  let calls = 0
  observe(t, () => {
    calls++
  })
  await assert.rejects(rehearse(small, signal), /Memory stop/)
  assert.equal(calls, 0)
  memory.mock.mockImplementation(() => 256 * 1024 ** 2)
  const result = await rehearse({ ...small, concurrency: 4 }, signal)
  assert.equal(result.effectiveConcurrency, 1)
  assert.equal(calls, 6)
})

test('rejects out-of-budget settings, extra destinations and CLI target flags', async () => {
  for (const bad of [
    { requests: 5 },
    { requests: 97 },
    { requests: 7.5 },
    { concurrency: 0 },
    { concurrency: 5 },
    { host: '127.0.0.1' },
    { url: 'https://example.invalid' },
  ])
    await assert.rejects(rehearse({ ...small, ...bad }, signal), /Use only/)
  assert.throws(
    () =>
      execFileSync(process.execPath, ['benchmarks/recovery.ts', '--target', 'example.invalid'], {
        stdio: 'pipe',
        timeout: 5000,
      }),
    /Recovery experiment incomplete/,
  )
})
