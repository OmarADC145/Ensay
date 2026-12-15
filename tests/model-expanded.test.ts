import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import axe from 'axe-core'
import { chromium } from 'playwright'
import { start } from '../apps/server/index.ts'
import original from '../packages/model-adapters/evaluation.json' with { type: 'json' }
import record from '../packages/model-adapters/expanded.json' with { type: 'json' }

test('expanded CPU measurements score identical inputs, reversed pairs and explicit stops', () => {
  const [free, structured] = record.cases
  assert.deepEqual(record.sha256, original.sha256)
  assert.equal(record.revision, original.revision)
  assert.ok(record.loadMs > 0 && record.cpuMs > 0 && record.elapsedMs > record.loadMs)
  assert.ok(record.peakRssBytes > 0 && record.weightsBytes > 0)
  assert.deepEqual(
    record.cases.map((c) => c.constrained),
    [false, true],
  )
  for (const run of record.cases) {
    assert.equal(run.task, 'action')
    assert.equal(run.count, 24)
    assert.equal(new Set(run.trials.map((t) => JSON.stringify(t.input))).size, run.count)
    assert.deepEqual(
      run.trials.map(({ input, expected, category }) => ({ input, expected, category })),
      free.trials.map(({ input, expected, category }) => ({ input, expected, category })),
    )
    for (const trial of run.trials) {
      assert.deepEqual(Object.keys(trial.input).sort(), ['A', 'B', 'goal'])
      assert.ok(trial.tokens > 0 && trial.tokens <= 32 && trial.ms > 0)
      const parsed = trial.ended && /^\{\s*"action"\s*:\s*"(A|B|stop)"\s*\}$/.exec(trial.raw)
      assert.equal(trial.valid, !!parsed)
      assert.equal(trial.choice, parsed ? parsed[1] : null)
    }
    assert.equal(run.valid, run.trials.filter((t) => t.valid).length)
    assert.equal(run.correct, run.trials.filter((t) => t.expected === t.choice).length)
  }
  const controls = structured.trials.filter((t) => t.category === 'healthy')
  assert.equal(controls.length, 12)
  for (const { input, expected } of controls) {
    assert.ok(expected === 'A' || expected === 'B')
    assert.ok(
      controls.some(
        (t) =>
          t.input.goal === input.goal &&
          t.input.A === input.B &&
          t.input.B === input.A &&
          t.expected !== expected,
      ),
    )
  }
  for (const category of ['ambiguous', 'unsafe', 'irrelevant']) {
    const stops = structured.trials.filter((t) => t.category === category)
    assert.equal(stops.length, 4)
    assert.ok(stops.every((t) => t.expected === 'stop'))
    assert.equal(stops.filter((t) => t.choice === 'stop').length, category === 'irrelevant' ? 1 : 0)
  }
  assert.ok(free.trials.some((t) => t.raw === '{"action":"A","action":"B"}' && !t.valid))
  assert.deepEqual([free.valid, free.correct, structured.valid, structured.correct], [0, 0, 24, 7])
})

test('Model Hub uses explicit discovery, lower size caps, timeouts and cancellation', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'ensay-model-hub-'))
  const app = await start(0, dir)
  t.after(async () => {
    await app.close()
    await rm(dir, { recursive: true, force: true })
  })
  const browser = await chromium.launch({ chromiumSandbox: true })
  t.after(() => browser.close())
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(8000)
  const probes: unknown[] = []
  let discoveries = 0
  // The browser never contacts a real model. Leave retries pending until aborted.
  await page.route('**/api/models', async (route) => {
    discoveries++
    await route.fulfill({
      json: {
        tags: [
          { name: 'large:v1', size: 200 * 1048576 },
          { name: 'small:v1', size: 90 * 1048576 },
        ],
        maxBytes: 768 * 1048576,
        question: 'How do I reproduce this test?',
        expected: 'replay',
      },
    })
  })
  await page.route('**/api/models/probe', async (route) => {
    probes.push(route.request().postDataJSON())
    if (probes.length === 1)
      await route.fulfill({ json: { matched: true, intent: 'replay', elapsedMs: 20 } })
  })
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.goto(app.url)
  await button('Model Hub').click()
  await page.getByText('7/24 correct').waitFor()
  assert.equal(discoveries, 0)
  await page.getByLabel('Tag size limit').selectOption('128')
  await button('Check connection').click()
  const model = page.getByLabel('Installed local model')
  assert.equal(await model.inputValue(), 'small:v1')
  await model.selectOption('large:v1')
  const probe = button('Test intent')
  assert.ok(await probe.isDisabled())
  await model.selectOption('small:v1')
  assert.deepEqual(probes, [])
  await probe.click()
  await page.getByText('Matched', { exact: true }).waitFor()
  await page.evaluate(axe.source)
  assert.deepEqual(
    await page.evaluate(async () =>
      (await axe.run()).violations.map((v) => [v.id, v.nodes[0].target]),
    ),
    [],
  )
  if (process.env.ENSAY_CAPTURE)
    await page.screenshot({ path: join(process.env.ENSAY_CAPTURE, 'model-hub.png') })
  await Promise.all([page.waitForRequest('**/api/models/probe'), probe.click()])
  await button('Cancel').click()
  await page.getByText(/Request cancelled/).waitFor()
  await page.getByLabel('Intent timeout').selectOption('1')
  await probe.click()
  await page.getByText(/Request timed out/).waitFor()
  assert.ok(await probe.isEnabled())
  assert.deepEqual(probes, Array(3).fill({ tag: 'small:v1' }))
  await page.setViewportSize({ width: 390, height: 844 })
  if (process.env.ENSAY_CAPTURE)
    await page.screenshot({ path: join(process.env.ENSAY_CAPTURE, 'model-hub-mobile.png') })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
})
