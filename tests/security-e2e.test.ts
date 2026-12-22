import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import axe from 'axe-core'
import { start } from '../apps/server/index.ts'
import { verifyProof } from '../packages/evidence/index.ts'

test('Security lab records three revisions, inspects a linked failure and verifies the correction', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'ensay-business-'))
  const app = await start(0, dir)
  t.after(async () => {
    await app.close()
    await rm(dir, { recursive: true, force: true })
  })
  const browser = await chromium.launch({ chromiumSandbox: true })
  t.after(() => browser.close())
  const p = await browser.newPage({
    viewport: { width: 1440, height: 1050 },
    reducedMotion: 'reduce',
  })
  const problems: string[] = []
  p.on('pageerror', (e) => problems.push(e.name))
  p.setDefaultTimeout(9000)
  const main = p.getByRole('main')
  const nav = (name: string) =>
    p.getByRole('navigation').getByRole('button', { name, exact: true }).click()
  const button = (name: string) => main.getByRole('button', { name, exact: true })
  async function check(name: string) {
    await p.evaluate(() => document.fonts.ready.then(() => true))
    await p.evaluate(axe.source)
    const results = await p.evaluate(async () => ({
      issues: (await axe.run()).violations.map((v) => [v.id, v.nodes[0].target]),
      overflow: document.documentElement.scrollWidth - window.innerWidth,
    }))
    if (process.env.ENSAY_CAPTURE)
      await p.screenshot({ path: join(process.env.ENSAY_CAPTURE, name + '.png'), fullPage: true })
    assert.deepEqual(results, { issues: [], overflow: 0 })
  }
  await p.goto(app.url)
  await nav('Security lab')
  for (const r of ['healthy', 'defective', 'corrected']) {
    await button('Run ' + r).click()
    if (r !== 'corrected')
      await main
        .getByText(new RegExp(r + ' · ' + (r === 'healthy' ? 'passed' : 'failed')))
        .waitFor()
  }
  await main.getByText(/Fixture correction verified/).waitFor()
  await main.getByRole('button', { name: /Payment verification/ }).click()
  await check('security')
  await p.setViewportSize({ width: 390, height: 844 })
  await check('security-mobile')
  await p.setViewportSize({ width: 1440, height: 1050 })
  const [file] = await Promise.all([
    p.waitForEvent('download'),
    main.getByRole('link', { name: 'Export latest proof' }).click(),
  ])
  assert.equal(
    verifyProof(await readFile(await file.path())).manifest.run.securityRevision,
    'corrected',
  )
  await main.getByRole('button', { name: /Defective.*Event 11/ }).click()
  await main.getByText('security.v1.payment', { exact: true }).first().waitFor()
  await nav('Security lab')
  await main.getByRole('button', { name: /Payment verification/ }).click()
  await button('Failure DNA').click()
  assert.equal(await p.getByLabel('Finding', { exact: true }).inputValue(), '5')
  await main.getByText(/Consume event IDs atomically/).waitFor()
  await nav('Security lab')
  await button('Compare runs').click()
  await main.getByText('Fixture correction verified', { exact: true }).waitFor()
  await nav('Security lab')
  await button('Release gate').click()
  await p.getByLabel(/Require repair/).check()
  await main.getByText('ALLOWED', { exact: true }).waitFor()
  assert.deepEqual(problems, [])
})
