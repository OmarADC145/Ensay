import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { allowedRequest, ownsLab, startLab } from '../apps/demo/index.ts'
import { checkout, type EngineContext, type Run } from '../packages/protocol/index.ts'
import { execute } from '../packages/runner/index.ts'

function fixture(lab: string, engine: Run['engine'] = 'journey') {
  const run: Run = {
    id: 'runner-test',
    projectId: 'project',
    version: 1,
    browser: '',
    started: Date.now(),
    duration: 0,
    status: 'running',
    events: [],
    samples: [],
    findings: [],
    fixed: true,
    scenario: { ...checkout },
    engine,
  }
  const abort = new AbortController()
  const shots: Buffer[] = []
  const ctx: EngineContext = {
    lab,
    run,
    signal: abort.signal,
    emit: (e) => run.events.push(e),
    sample: (s) => run.samples.push(s),
    finding: (f) => run.findings.push(f),
    saveShot: (png) => {
      shots.push(png)
      return createHash('sha256').update(png).digest('hex')
    },
  }
  return { ctx, run, abort, shots }
}

async function openLab(t: TestContext) {
  const lab = await startLab()
  t.after(() => lab.close())
  return lab.url
}

test('lab authority covers exact local paths and expires at shutdown', async () => {
  const lab = await startLab()
  const { url } = lab
  try {
    assert.match(url, /^http:\/\/127\.0\.0\.1:\d+$/)
    assert.equal(allowedRequest(url + '/?fixed=1', url, 'GET'), true)
    assert.equal(allowedRequest(url + '/api/orders', url, 'POST'), true)
    for (const target of [
      url + '/api/orders',
      url + '/?fixed=0&url=other',
      url + '/api/stock?seed=1&i=300',
      url.replace('127.0.0.1', 'localhost'),
      url.replace('127.0.0.1', 'user@127.0.0.1'),
      'http://127.0.0.1:1/',
    ]) {
      assert.equal(allowedRequest(target, url, 'GET'), false)
    }
    assert.equal(allowedRequest(url + '/', url, 'PUT'), false)
  } finally {
    await lab.close()
  }
  assert.equal(ownsLab(url), false)
  for (const target of [url, 'http://127.0.0.1:1']) {
    const { ctx, run } = fixture(target, 'load')
    assert.equal(await execute(ctx), 'inconclusive')
    assert.equal(run.samples.length, 0)
  }
})

test('lab API validates origin, variant and order contract without processing payments', async (t) => {
  const url = await openLab(t)
  assert.equal((await fetch(url + '/?fixed=2')).status, 404)
  const order = async (payload: unknown, origin = url) =>
    fetch(url + '/api/orders', {
      method: 'POST',
      headers: { origin, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  const valid = { sku: 'orbit-01', quantity: 1 }
  assert.equal((await order(valid, 'http://127.0.0.1:1')).status, 403)
  assert.equal((await order({ product: 'orbit-01', quantity: 1 })).status, 422)
  assert.equal((await order({ ...valid, quantity: 0 })).status, 422)
  assert.equal((await order(valid)).status, 201)
  for (const quantity of [-1, 0.5, 10, '1', null, Number.MAX_SAFE_INTEGER]) {
    assert.equal((await order({ ...valid, quantity })).status, 422)
  }
  for (const extra of [{ price: 50 }, { coupon: 'test' }, { paid: true }, { role: 'staff' }]) {
    assert.equal((await order({ ...valid, ...extra })).status, 422)
  }
  assert.deepEqual(await (await order({ ...valid, quantity: 9 })).json(), {
    receipt: 'ORBIT-001',
    currency: 'USD',
    totalCents: 224100,
  })
})

test('load is bounded to 1–4 stock clients and does not launch a browser', async (t) => {
  const { ctx, run, shots } = fixture(await openLab(t), 'load')
  assert.equal(await execute(ctx), 'passed')
  assert.ok([24, 48, 72, 96].includes(run.samples.length))
  assert.ok(run.samples.every((sample) => sample.ok && sample.latency > 0))
  assert.equal(shots.length, 0)
  assert.equal(run.browser, '')
})

test('cancellation stops an active journey and its probes', async (t) => {
  const { abort, ctx, run } = fixture(await openLab(t))
  const record = ctx.emit
  ctx.emit = (event) => {
    record(event)
    if (event.kind === 'action') abort.abort()
  }
  assert.equal(await execute(ctx), 'cancelled')
  assert.ok(run.events.some((event) => event.kind === 'action'))
  assert.equal(run.findings.length, 0)
})

test('a mobile checkout with injected offline fault produces evidence distinct from 422', async (t) => {
  const { ctx, run, shots } = fixture(await openLab(t))
  run.scenario.profile = 'Mobile'
  run.scenario.network = 'Offline on submit'
  assert.equal(await execute(ctx), 'failed')
  assert.deepEqual(
    run.findings.map((f) => f.id),
    ['network-offline'],
  )
  const event = run.events[run.findings[0].event]
  assert.equal(event.step, 'submit')
  assert.equal(event.outcome, 'error')
  assert.ok(event.shot)
  assert.equal(shots.length, 7)
  assert.equal(shots[0].readUInt32BE(16), 390)
  assert.ok(!run.events.some((e) => e.message.includes('422')))
})

test('corrected keyboard journey retains cart across reload and confirms order under delay', async (t) => {
  const { ctx, run, shots } = fixture(await openLab(t))
  run.scenario.profile = 'Keyboard'
  run.scenario.network = 'Slow'
  assert.equal(await execute(ctx), 'passed')
  assert.equal(run.samples.length, 48)
  assert.equal(shots.length, 7)
  assert.equal(shots[0].readUInt32BE(16), 1160)
  assert.ok(shots.every((image) => image.length <= 1024 ** 2))
  assert.ok(run.events.some((e) => e.kind === 'network' && e.message.includes('201')))
  assert.ok(run.events.some((e) => e.step === 'reload' && e.shot && e.outcome === 'ok'))
  assert.ok(run.events.some((e) => e.message.includes('axe-core') && e.outcome === 'ok'))
  assert.ok(run.events.some((e) => e.step === 'confirm' && e.shot && e.outcome === 'ok'))
})
