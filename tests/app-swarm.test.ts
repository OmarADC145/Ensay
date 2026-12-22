import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { start } from '../apps/server/index.ts'
import { startFixture } from '../apps/fixtures/index.ts'
import { LabClient } from '../packages/cli/client.ts'
import { compareConditions } from '../packages/protocol/compare.ts'
import { defaultFlow, localScenario } from '../packages/protocol/index.ts'

test('application swarm uses three isolated journeys and preserves each proof, shared cancellation and permissions', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'ensay-swarm-'))
  const app = await start(0, dir)
  t.after(async () => {
    await app.close()
    await rm(dir, { recursive: true, force: true })
  })
  const client = new LabClient(new URL(app.url).port)
  const project = (await client.state()).projects[0]
  const fixture = await startFixture('tasks', (await client.challenge(project.id)).token, 'patched')
  t.after(() => fixture.close())
  const target = {
    port: fixture.port,
    revision: 'patched',
    screenshots: false,
    scope: 'interact' as const,
  }
  await client.connect(project.id, target)
  const solo = {
    engine: 'local',
    projectId: project.id,
    scenario: localScenario(defaultFlow),
    flow: defaultFlow,
    team: 'auto',
  } as const
  await assert.rejects(client.run(solo), /explicitly selected/)
  const browser = await chromium.launch({ chromiumSandbox: true })
  t.after(() => browser.close())
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1060 },
    reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(18000)
  await page.goto(app.url)
  await page.getByRole('navigation').getByText('Scenario Studio').click()
  await page.getByLabel('Test audience').selectOption('auto')
  await page.getByRole('button', { name: 'Run app swarm' }).click()
  const group = page.getByLabel('App swarm')
  await group.getByText('3 of 3 sessions retained', { exact: false }).waitFor()
  await t.waitFor(
    async () =>
      assert.equal((await client.state()).runs.filter((r) => r.status === 'passed').length, 3),
    { timeout: 18000 },
  )
  const runs = (await client.state()).runs
  assert.deepEqual(
    runs.map((r) => r.scenario.profile),
    ['Desktop', 'Mobile', 'Keyboard'],
  )
  assert.equal(new Set(runs.map((r) => r.environment?.team?.id)).size, 1)
  for (const r of runs) {
    const proof = await client.proofRun(r.id)
    assert.equal(proof.id, r.id)
    assert(proof.environment?.team?.slots)
    assert(proof.events.some((e) => e.assertion === 'local.v2.saved' && e.outcome === 'ok'))
    assert(
      compareConditions(r, { ...r, environment: { ...r.environment!, team: undefined } }).includes(
        'agent scheduling',
      ),
    )
  }
  await group.getByRole('button', { name: /Keyboard.*passed/ }).click()
  await page.getByRole('link', { name: 'Export proof' }).waitFor()
  if (process.env.ENSAY_CAPTURE)
    await page.screenshot({ path: join(process.env.ENSAY_CAPTURE, 'app-swarm.png') })
  await page.setViewportSize({ width: 390, height: 844 })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  const startTeam = await fetch(app.url + '/api/runs', {
    method: 'POST',
    headers: { 'x-ensay': '1', 'content-type': 'application/json' },
    body: JSON.stringify({ ...solo, team: 'eco', expectedTarget: target }),
  })
  assert.equal(startTeam.status, 202)
  await client.cancel()
  await t.waitFor(
    async () =>
      assert.equal((await client.state()).runs.filter((r) => r.status === 'cancelled').length, 3),
    { timeout: 10000 },
  )
  assert((await client.state()).runs.slice(0, 3).every((r) => r.environment?.team?.slots === 1))
})
