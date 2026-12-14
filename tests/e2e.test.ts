import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import axe from 'axe-core'
import { chromium, type Locator, type Page } from 'playwright'
import { start } from '../apps/server/index.ts'
import { verifyProof } from '../packages/evidence/index.ts'
import { checkout, type Run, type Status } from '../packages/protocol/index.ts'

async function launch(page: Page, action: Locator) {
  const [response] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/api/runs') && r.request().method() === 'POST'),
    action.click(),
  ])
  assert.equal(response.status(), 202)
  const run: Run = await response.json()
  // A replay can have the same scenario name and verdict as the previous run.
  // Wait for the selected identifier before inspecting its status.
  await page.waitForFunction(
    (id) =>
      document.querySelector<HTMLSelectElement>('select[aria-label="Selected run"]')?.value === id,
    run.id,
  )
  return run
}

async function verdict(page: Page, expected: Status) {
  const pill = page
    .locator('main .pill')
    .filter({ hasText: /^(failed|passed|cancelled|inconclusive)$/i })
    .first()
  await pill.waitFor({ timeout: 70000 })
  assert.equal((await pill.innerText()).trim().toLowerCase(), expected)
}

async function downloadProof(page: Page, id: string) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('link', { name: 'Export proof' }).click(),
  ])
  assert.equal(download.suggestedFilename(), 'ensay-' + id + '.proof')
  const { manifest } = verifyProof(readFileSync(await download.path()))
  assert.equal(manifest.run.id, id)
  assert.ok(manifest.images.length > 0)
  assert.deepEqual(manifest.run.scenario, checkout)
  assert.equal(manifest.run.samples.length, 48)
  return manifest.run
}

test(
  'dashboard · create, cancel, inspect, export, replay, patch and compare Orbit checkout',
  { timeout: 240_000 },
  async (t) => {
    assert.ok(
      existsSync(new URL('../apps/dashboard/dist/index.html', import.meta.url)),
      'Build the dashboard with npm run build before running the browser test.',
    )
    const dir = mkdtempSync(join(tmpdir(), 'ensay-e2e-'))
    const host = await start(0, dir)
    const errors: string[] = []
    try {
      const browser = await chromium.launch({ chromiumSandbox: true })
      try {
        const page = await browser.newPage({
          viewport: { width: 1440, height: 1000 },
          reducedMotion: 'reduce',
          acceptDownloads: true,
        })
        page.setDefaultTimeout(15000)
        page.on('pageerror', (error) => errors.push(error.message))
        const button = (name: string) => page.getByRole('button', { name, exact: true })
        const nav = (name: string) => page.getByRole('navigation').getByRole('button', { name })
        const heading = (name: string) => page.getByRole('heading', { name, level: 1 })
        try {
          await page.goto(host.url)
          await heading('Mission Control').waitFor()
          await button('Orbit Store Local project · Switch or create project').click()
          await button('Create project').click()
          await page.getByLabel('Project name').fill('Release rehearsal')
          await button('Create project').click()
          await page.locator('header').getByText('Release rehearsal').waitFor()

          await button('Demo lab').click()
          const [lab] = await Promise.all([
            page.waitForEvent('popup'),
            page.getByRole('link', { name: 'Open storefront' }).click(),
          ])
          await lab.getByRole('button', { name: 'Add to cart' }).waitFor()
          assert.equal(new URL(lab.url()).hostname, '127.0.0.1')
          await lab.close()
          await page.keyboard.press('Escape')

          await button('New run').click()
          await page
            .getByRole('combobox', { name: 'Network', exact: true })
            .selectOption({ label: 'Slow' })
          await launch(page, button('Start run'))
          await button('Stop run').click()
          await verdict(page, 'cancelled')

          await nav('Mission Control').click()
          await button('New run').click()
          await page
            .getByRole('combobox', { name: 'Scenario', exact: true })
            .selectOption({ label: 'Checkout flow' })
          const baseline = await launch(page, button('Start run'))
          await verdict(page, 'failed')
          await nav('Findings').click()
          await page
            .getByText(/Checkout rejected.*422/)
            .first()
            .waitFor()
          await button('Inspect evidence').click()
          await heading('Time Machine').waitFor()
          await page.waitForFunction(() =>
            Array.from(
              document.querySelectorAll<HTMLImageElement>('main img[src^="/api/shots/"]'),
            ).some((image) => image.naturalWidth > 0),
          )
          const failure = await downloadProof(page, baseline.id)
          assert.equal(failure.status, 'failed')
          assert.equal(failure.fixed, false)
          const finding = failure.findings.find((f) => f.id === 'checkout-contract')
          assert.ok(finding)
          const frame = failure.events[finding.event]
          assert.match(frame.message, /HTTP 422/)
          assert.ok(frame.shot)
          await page
            .locator('main img[src="/api/shots/' + frame.shot + '"]')
            .first()
            .waitFor()

          const timeline = page.getByRole('slider', { name: 'Timeline', exact: true })
          assert.equal(await timeline.inputValue(), String(finding.event))
          await button('Previous event').click()
          assert.equal(await timeline.inputValue(), String(finding.event - 1))
          await button('Next event').click()
          assert.equal(await timeline.inputValue(), String(finding.event))
          await button('Why did this fail?').click()
          await page
            .getByRole('button', { name: 'Event ' + (finding.event + 1) + ' ↗', exact: true })
            .click()
          await page.locator('main').getByRole('button', { name: 'Failure DNA' }).click()
          await heading('Failure DNA').waitFor()
          await button('Inspect event').click()
          await heading('Time Machine').waitFor()

          const replay = await launch(page, button('Re-run'))
          assert.notEqual(replay.id, baseline.id)
          await verdict(page, 'failed')
          const repeated = await downloadProof(page, replay.id)
          assert.equal(repeated.fixed, false)
          assert.deepEqual(
            repeated.findings.map((f) => f.id),
            failure.findings.map((f) => f.id),
          )

          await button('Review fix').click()
          await page.getByRole('dialog', { name: 'Review demo fix' }).waitFor()
          const patched = await launch(page, button('Apply fix & verify'))
          await verdict(page, 'passed')
          const result = await downloadProof(page, patched.id)
          assert.equal(result.fixed, true)
          assert.equal(result.status, 'passed')
          assert.equal(result.findings.length, 0)
          assert.ok(result.events.some((e) => e.message === 'POST /api/orders → 201'))
          assert.ok(
            result.events.some(
              (e) => e.step === 'confirm' && e.kind === 'check' && e.outcome === 'ok' && e.shot,
            ),
          )

          await button('Compare').click()
          await heading('Compare runs').waitFor()
          await page.getByText('Checkout fix verified', { exact: true }).waitFor()
          await button('Pixels').click()
          await page
            .getByText(/pixels changed/)
            .first()
            .waitFor()
          await page.reload()
          await heading('Mission Control').waitFor()
          await page.locator('header').getByText('Release rehearsal').waitFor()
          await page.evaluate(axe.source)
          const violations = await page.evaluate(async () =>
            (await axe.run(document)).violations.map((v) => v.id),
          )
          assert.deepEqual(violations, [])
          await page.setViewportSize({ width: 390, height: 844 })
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
          await page.setViewportSize({ width: 1440, height: 1000 })
          await nav('Run history').click()
          const history = page.locator('tbody tr')
          await history.first().waitFor()
          assert.deepEqual(
            (await history.locator('.pill').allTextContents()).map((s) => s.toLowerCase().trim()),
            ['passed', 'failed', 'failed', 'cancelled'],
          )
          await page
            .getByRole('combobox', { name: 'Status', exact: true })
            .selectOption({ label: 'failed' })
          assert.equal(await history.count(), 2)
          await nav('Scenario Studio').click()
          await button('Verify confirmation').click()
          await button('Remove step 7').click()
          await button('Undo step edit').click()
          const seed = page.getByRole('textbox', { name: 'Seed', exact: true })
          await seed.fill('100000')
          await page.getByText('Enter a seed of one to five digits.').waitFor()
          assert.equal(await button('Save as').isDisabled(), true)
          await seed.fill('324')
          await button('Save as').click()
          await page.getByLabel('Scenario name').fill('Saved checkout')
          await button('Save scenario').click()
          await button('Save').waitFor()
          await page.reload()
          await button('New run').click()
          await page
            .getByRole('combobox', { name: 'Scenario', exact: true })
            .selectOption({ label: 'Saved checkout' })
          await page.getByText(/7 steps · Seed 324/).waitFor()
          assert.deepEqual(errors, [])
        } catch (error) {
          t.diagnostic('Browser errors ' + JSON.stringify(errors))
          t.diagnostic((await page.locator('body').innerText()).slice(0, 1600))
          throw error
        }
      } finally {
        await browser.close()
      }
    } finally {
      await host.close()
      rmSync(dir, { recursive: true, force: true })
    }
  },
)
