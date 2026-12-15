import assert from 'node:assert/strict'
import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { chromium } from 'playwright'
import axe from 'axe-core'
import { start } from '../apps/server/index.ts'
import { startDaybook } from '../apps/fixtures/daybook.ts'
import { LabClient } from '../packages/cli/client.ts'
import { flowSchema, localScenario } from '../packages/protocol/index.ts'
import { verifyProof } from '../packages/evidence/index.ts'
import { policySchema } from '../packages/protocol/policy.ts'

test('low resource rehearsal, evidence links, policy download, interrupted and restored mock', async (t) => {
  const before = process.env.ENSAY_LOW_RESOURCE
  process.env.ENSAY_LOW_RESOURCE = '1'
  const dir = await mkdtemp(join(tmpdir(), 'ensay-long-'))
  const app = await start(0, dir)
  const client = new LabClient(new URL(app.url).port)
  const { id } = await client.create('Daybook')
  const { token } = await client.challenge(id)
  const site = await startDaybook(token, 'patched')
  t.after(async () => {
    if (before === undefined) delete process.env.ENSAY_LOW_RESOURCE
    else process.env.ENSAY_LOW_RESOURCE = before
    await app.close()
    await site.close()
    await rm(dir, { recursive: true, force: true })
  })
  const target = {
    port: site.port,
    scope: 'disposable' as const,
    revision: 'patched',
    screenshots: true,
  }
  await client.connect(id, target)
  const flow = flowSchema.parse(JSON.parse(await readFile('examples/flows/daybook.json', 'utf8')))
  await client.save(id, flow)
  const browser = await chromium.launch({ chromiumSandbox: true })
  t.after(() => browser.close())
  const p = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    reducedMotion: 'reduce',
  })
  p.setDefaultTimeout(12000)
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.name))
  const nav = (name: string) => p.getByRole('navigation').getByRole('button', { name })
  const button = (name: string) => p.getByRole('button', { name, exact: true })
  const capture = async (name: string) => {
    await p.evaluate(() => document.fonts.ready.then(() => true))
    if (process.env.ENSAY_CAPTURE)
      await p.screenshot({
        path: join(process.env.ENSAY_CAPTURE, name + '.png'),
        animations: 'disabled',
      })
    await p.evaluate(axe.source)
    const violations = await p.evaluate(async () =>
      (await axe.run()).violations.map((v) => [v.id, v.nodes[0].target]),
    )
    assert.deepEqual(violations, [], name + ' ' + JSON.stringify(violations))
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      p.viewportSize()!.width,
    )
  }
  await p.goto(app.url)
  await nav('Scenario Studio').click()
  await button('Run scenario').click()
  await button('Stop run').waitFor()
  const startAt = performance.now()
  await nav('Mission Control').click()
  await p.getByRole('heading', { name: 'Mission Control', exact: true }).waitFor()
  const navMs = Math.round(performance.now() - startAt)
  await p.getByText('Selected flow passed', { exact: true }).waitFor({ timeout: 30000 })
  const state = await client.state()
  const run = state.runs[0]
  assert.equal(run.environment?.lowResource, true)
  assert.equal(run.status, 'passed')
  assert.equal(verifyProof(await client.proof(run.id)).manifest.run.target?.scope, 'disposable')
  await nav('Evidence map').click()
  await p.getByText('ALLOWED', { exact: true }).waitFor()
  await button('Zoom in').click()
  await button('Zoom out').click()
  await p.getByLabel('Filter evidence').fill('changed')
  await p.getByRole('button', { name: /local.v2.changed/ }).click()
  await p.getByLabel('Filter evidence').fill('')
  await capture('observed')
  await p.getByLabel('Required assertion').selectOption('local.v2.changed')
  await p.getByLabel('Require accessibility').check()
  const [download] = await Promise.all([
    p.waitForEvent('download'),
    p.getByRole('link', { name: 'Save policy' }).click(),
  ])
  assert.deepEqual(
    policySchema.parse(JSON.parse(await readFile(await download.path(), 'utf8'))).assertions,
    ['local.v2.changed'],
  )
  await p.setViewportSize({ width: 390, height: 844 })
  await capture('observed-mobile')
  await p.setViewportSize({ width: 1440, height: 1000 })
  await button('Open in Time Machine').click()
  await p.getByRole('heading', { name: 'Time Machine', exact: true }).waitFor()
  await nav('Resilience lab').click()
  await p.getByLabel('Total requests').fill('96')
  await p.getByLabel('Max clients').selectOption('1')
  await button('Run experiment').click()
  const [stop] = await Promise.all([
    p.waitForResponse((r) => r.url().endsWith('/api/recovery/cancel')),
    button('Stop experiment').click(),
  ])
  assert.equal(stop.status(), 200)
  await p.getByText(/Experiment stopped/).waitFor()
  await p.getByLabel('Total requests').fill('36')
  await p.getByLabel('Max clients').selectOption('2')
  await button('Run experiment').click()
  await p.getByText('Service recovered', { exact: true }).waitFor()
  await p.getByText('Header correction verified', { exact: true }).waitFor()
  await p.getByLabel('Measurement').selectOption('errorRate')
  await p.getByRole('button', { name: /^Recovery/ }).click()
  await capture('resilience')
  await p.setViewportSize({ width: 390, height: 844 })
  await capture('resilience-mobile')
  assert.equal(site.writes, 0)
  assert.deepEqual(errors, [])
  if (process.env.ENSAY_CAPTURE)
    await writeFile(
      join(process.env.ENSAY_CAPTURE, 'low-resource.json'),
      JSON.stringify(
        {
          browser: run.browser,
          revision: target.revision,
          environment: run.environment,
          status: run.status,
          durationMs: run.duration,
          serverRssMB: state.resources.rssMB,
          recordedEvents: run.events.length,
          navDuringRunMs: navMs,
          storedImageBytes: state.resources.storedBytes,
        },
        null,
        2,
      ),
    )
})
