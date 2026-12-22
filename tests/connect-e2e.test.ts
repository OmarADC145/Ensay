import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { chromium } from 'playwright'
import axe from 'axe-core'
import { start } from '../apps/server/index.ts'
import { publicFixture } from './connect-fixture.ts'

test('Website first run, link evidence, approved offline correction, DNS, cancellation and disconnect', async (t) => {
  const site = publicFixture(t)
  const dir = await mkdtemp(join(tmpdir(), 'ensay-public-'))
  const app = await start(0, dir)
  t.after(async () => {
    await app.close()
    await rm(dir, { recursive: true, force: true })
  })
  const browser = await chromium.launch({ chromiumSandbox: true })
  t.after(() => browser.close())
  const p = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    reducedMotion: 'reduce',
  })
  p.setDefaultTimeout(10000)
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.name))
  const button = (name: string) => p.getByRole('button', { name, exact: true })
  const input = p.getByLabel('Website URL')
  const check = async (name: string, width: number) => {
    await p.setViewportSize({ width, height: width < 500 ? 850 : 1000 })
    await p.evaluate(() => document.fonts.ready.then(() => true))
    if (name.includes('report')) {
      const note = p.getByRole('note', { name: 'Next step' })
      assert.ok(await note.isVisible())
      assert.ok(
        await note.evaluate((n) => {
          const box = n.getBoundingClientRect()
          const panel = n.closest('.cx-results')!.getBoundingClientRect()
          return (
            box.left >= panel.left &&
            box.right <= panel.right &&
            box.top >= panel.top &&
            box.bottom <= panel.bottom
          )
        }),
      )
    }
    if (process.env.ENSAY_CAPTURE)
      await p.screenshot({
        path: join(process.env.ENSAY_CAPTURE, name + '.png'),
        animations: 'disabled',
        fullPage: true,
      })
    await p.evaluate(axe.source)
    const state = await p.evaluate(async () => ({
      overflow: document.documentElement.scrollWidth - innerWidth,
      issues: (await axe.run()).violations.map((v) => [v.id, v.nodes[0].target]),
    }))
    assert.deepEqual(state, { overflow: 0, issues: [] }, name + JSON.stringify(state))
  }
  await p.goto(app.url)
  await input.waitFor()
  assert.equal(site.calls.length, 0)
  await check('connect', 1440)
  await check('connect-mobile', 390)
  await input.fill('store.example.org?tracking=discard#fragment')
  assert.ok(await button('Start inspection').isDisabled())
  await button('Use clean URL').click()
  assert.equal(await input.inputValue(), 'store.example.org')
  assert.equal(site.calls.length, 0)
  await p.getByLabel('Inspection mode').selectOption('links')
  await button('Start inspection').click()
  await p.getByText('404 · Broken').waitFor()
  await p.getByText('405 · Unconfirmed').waitFor()
  assert.equal(site.calls.length, 6)
  await check('connect-report-mobile', 390)
  await check('connect-report', 1440)
  const width = p.locator('.cx-width summary').first()
  await width.focus()
  await p.keyboard.press('Enter')
  await p.getByText(/550 px of content in a 390 px viewport/).waitFor()
  await p.keyboard.press('Enter')
  const [download] = await Promise.all([
    p.waitForEvent('download'),
    p.getByRole('link', { name: 'Save report' }).click(),
  ])
  const raw = await readFile(await download.path(), 'utf8')
  assert.ok(!raw.includes('private-canary'))
  assert.equal(JSON.parse(raw).domain, 'store.example.org')
  await p.locator('.cx-grid summary').filter({ hasText: /lang/i }).first().click()
  await button('Review a local copy').click()
  await p.getByLabel('Static HTML file').setInputFiles({
    name: 'page.html',
    mimeType: 'text/html',
    buffer: Buffer.from('<html><body><p>Hello</p></body></html>'),
  })
  await p.getByLabel('Page language').fill('en')
  await button('Preview change').click()
  await button('Approve and verify copy').click()
  await p.getByText(/Verified on the copy/).waitFor()
  assert.equal(site.calls.length, 6)
  site.html = site.html
    .replace('<html>', '<html lang="en">')
    .replace('<img src="/private.jpg">', '')
  await button('Recheck').click()
  const rechecked = p.getByRole('region', { name: 'Rechecked rules' })
  await rechecked.getByText('Passed on recheck').waitFor()
  assert.match(await rechecked.innerText(), /html-has-lang\s+Passed on recheck/)
  assert.match(await rechecked.innerText(), /image-alt\s+Unconfirmed/)
  await button('Verify domain').click()
  await button('Create TXT instructions').click()
  await p.getByText('_ensay.store.example.org', { exact: true }).waitFor()
  site.txt = [[await p.locator('.cx-copy code').last().innerText()]]
  await button('Check TXT record').click()
  await p.getByText(/Record matched/).waitFor()
  await button('Forget record').click()
  await button('Shopify & GitHub').click()
  await p.getByLabel('Permanent shop domain').waitFor()
  await p.getByRole('combobox', { name: 'Provider' }).selectOption('github')
  await p.getByPlaceholder('owner/repository').fill('example/demo')
  await button('Read repository metadata').click()
  await p.getByText('Metadata received').waitFor()
  await button('Disconnect').click()
  assert.equal(await p.getByPlaceholder('owner/repository').inputValue(), '')
  assert.equal(await p.getByText('Metadata received').count(), 0)
  await button('Close connection options').click()
  await input.fill('store.example.org/slow')
  await button('Start inspection').click()
  await t.waitFor(() => assert.equal(site.calls.at(-1)?.path, '/slow'))
  await p.getByText(/Checking the address and reading/).waitFor()
  await button('Stop').click()
  await p.getByText('Inspection stopped.').waitFor()
  assert.equal(site.calls.filter((request) => request.path === '/slow').length, 1)
  await input.fill('store.example.org/wp-json/')
  await p.getByLabel('Inspection mode').selectOption('json')
  await button('Start inspection').click()
  await p.getByText('Valid JSON response').waitFor()
  await button('Clear inspection').click()
  assert.equal(await input.inputValue(), '')
  await input.fill('store.example.org')
  await p.getByLabel('Inspection mode').selectOption('page')
  site.html = '<form><input type="password"></form>'
  await button('Start inspection').click()
  await p.getByText(/Possible password/).waitFor()
  assert.equal(await p.getByRole('region', { name: 'Inspection report' }).count(), 0)
  await check('access-restricted', 320)
  assert.deepEqual(errors, [])
})

test('New run follows the selected site across views and restarts, never the demo or a stale domain', async (t) => {
  const site = publicFixture(t)
  const dir = await mkdtemp(join(tmpdir(), 'ensay-target-'))
  const app = await start(0, dir)
  t.after(async () => {
    await app.close()
    await rm(dir, { recursive: true, force: true })
  })
  const browser = await chromium.launch({ chromiumSandbox: true })
  t.after(() => browser.close())
  const page = await browser.newPage()
  page.setDefaultTimeout(8000)
  const run = page.getByRole('button', { name: 'New run', exact: true })
  const url = page.getByLabel('Website URL')
  let demos = 0
  page.on('request', (req) => {
    if (req.url().endsWith('/api/runs')) demos++
  })
  await page.goto(app.url)
  await run.click()
  await page.getByText('Enter the public website address.').waitFor()
  await url.fill('ensay-verification=sample')
  await page.getByText(/TXT records go in DNS/).waitFor()
  assert.equal(await url.inputValue(), '')
  await url.fill('store.example.org')
  await page.getByLabel('Inspection mode').selectOption('links')
  await page.getByLabel('Agent scheduling').selectOption('eco')
  await page.getByLabel('Remember domain').check()
  const inspect = async () => {
    const next = page.waitForResponse((r) => r.url().endsWith('/connect/inspect'))
    await run.click()
    const response = await next
    const data = await response.json()
    assert.equal(data.domain, 'store.example.org')
    assert.equal(data.mode, 'links')
    assert.equal(data.swarm.peak, 1)
    assert.equal(data.swarm.agents.length, 3)
    await page.getByText('404 · Broken').waitFor()
  }
  await inspect()
  await page.getByRole('navigation').getByRole('button', { name: 'Run history' }).click()
  await page.locator('button.record').click()
  await page.getByText('404 · Broken').waitFor()
  await inspect()
  await page.reload()
  await url.waitFor()
  assert.equal(await url.inputValue(), 'https://store.example.org')
  await inspect()
  await url.fill('store.example.org/private-canary')
  await page.reload()
  await url.waitFor()
  assert.equal(await url.inputValue(), '')
  assert.equal(demos, 0)
  assert.equal(site.calls.length, 18)
  await page.getByTitle(/Current target/).click()
  await page.getByRole('button', { name: /ZIP · Static app/ }).click()
  await page.getByRole('button', { name: 'Choose ZIP' }).waitFor()
  await page.getByRole('button', { name: 'Use URL' }).click()
  await url.waitFor()
  assert.equal(site.calls.length, 18)
})
