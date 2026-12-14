import assert from 'node:assert/strict'
import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { chromium } from 'playwright'
import axe from 'axe-core'
import { start } from '../apps/server/index.ts'
import { startFixture } from '../apps/fixtures/index.ts'
import { verifyProof } from '../packages/evidence/index.ts'

test('connect a local app, record failure, inspect proof and verify another revision', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'ensay-ui-'))
  const app = await start(0, dir)
  let fixture: Awaited<ReturnType<typeof startFixture>> | undefined
  t.after(async () => {
    await fixture?.close()
    await app.close()
    await rm(dir, { recursive: true, force: true })
  })
  const browser = await chromium.launch({ chromiumSandbox: true })
  t.after(() => browser.close())
  const p = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    reducedMotion: 'reduce',
  })
  p.setDefaultTimeout(13000)
  const errors: string[] = []
  p.on('pageerror', (err) => errors.push(err.name))
  const button = (name: string) => p.getByRole('button', { name, exact: true })
  const nav = (name: string) => p.getByRole('navigation').getByRole('button', { name })
  const capture = async (name: string) => {
    await p.evaluate(() => document.fonts.ready.then(() => true))
    if (process.env.ENSAY_CAPTURE)
      await p.screenshot({
        path: join(process.env.ENSAY_CAPTURE, name + '.png'),
        animations: 'disabled',
      })
    await p.evaluate(axe.source)
    const issues = await p.evaluate(async () =>
      (await axe.run()).violations.map((v) => [v.id, v.nodes[0].target]),
    )
    assert.deepEqual(issues, [], name + ' ' + JSON.stringify(issues))
  }
  await p.goto(app.url)
  await button('Orbit Store Local project · Switch or create project').click()
  await button('Create project').click()
  await p.getByLabel('Project name').fill('Field notes')
  await button('Create project').click()
  await p.locator('header').getByText('Field notes').waitFor()
  for (const revision of ['original', 'patched'] as const) {
    await button(revision === 'original' ? 'Connect local app' : 'Edit connection').click()
    await button('Generate marker').click()
    const token = await p.getByLabel('Ownership marker').inputValue()
    const port = fixture?.port
    await fixture?.close()
    fixture = await startFixture('tasks', token, revision, port)
    await p.getByLabel('Local URL').fill('http://localhost:' + fixture.port)
    await p.getByLabel('Revision', { exact: true }).fill(revision)
    await p.getByLabel('Include screenshots').check()
    await p.getByLabel('I own or have permission').check()
    await button('Verify & connect').click()
    await button('Run scenario').waitFor()
    if (revision === 'original') await capture('local-studio')
    await button('Run scenario').click()
    const link = p.getByRole('link', { name: 'Export proof' })
    await link.waitFor()
    const [download] = await Promise.all([p.waitForEvent('download'), link.click()])
    const bytes = await readFile(await download.path())
    assert(!bytes.includes(token))
    const run = verifyProof(bytes).manifest.run
    assert.equal(run.status, revision === 'original' ? 'failed' : 'passed')
    assert.equal(run.target?.revision, revision)
    if (process.env.ENSAY_CAPTURE)
      await writeFile(join(process.env.ENSAY_CAPTURE, revision + '.proof'), bytes)
    if (revision === 'original') {
      assert.equal(run.findings[0].id, 'local.v2.saved')
      await capture('local-replay')
      await nav('Proof Capsules').click()
      await p
        .getByLabel('Proof file')
        .setInputFiles({ name: 'tasks.proof', mimeType: 'application/octet-stream', buffer: bytes })
      await p.getByText('Integrity verified', { exact: true }).waitFor()
      await capture('local-proof')
      await nav('Mission Control').click()
      await button('Edit connection').waitFor()
    } else {
      await button('Compare').click()
      await p.getByText('Local repair verified', { exact: true }).waitFor()
      await capture('local-compare')
    }
  }
  await nav('Scenario Studio').click()
  await button('Run scenario').waitFor()
  await p.setViewportSize({ width: 390, height: 844 })
  await capture('local-mobile')
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 390)
  assert.deepEqual(errors, [])
})
