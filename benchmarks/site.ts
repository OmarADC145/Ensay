// Exercise the Pages subdirectory without opening a listener or fetching remote content.
import assert from 'node:assert/strict'
import { readdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import axe from 'axe-core'

const root = 'https://pages.invalid/Ensay/'
const files = new Map<string, string>()
for (const folder of ['', 'assets/']) {
  const dir = new URL('../website/' + folder, import.meta.url)
  for (const f of await readdir(dir, { withFileTypes: true }))
    if (f.isFile()) files.set(root + folder + f.name, fileURLToPath(new URL(f.name, dir)))
}
files.set(root, files.get(root + 'index.html')!)
const browser = await chromium.launch({ chromiumSandbox: true })
try {
  const page = await browser.newPage({
    offline: true,
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
  })
  const errors: string[] = []
  page.setDefaultTimeout(8000)
  page.on('pageerror', (error) => errors.push(error.name))
  await page.route('**/*', async (route) => {
    const path = files.get(route.request().url())
    if (path && route.request().method() === 'GET') return route.fulfill({ path })
    errors.push('Unexpected resource')
    await route.abort()
  })
  const anchors = new Set<string>()
  const links = new Set<string>()
  const checks = []
  for (const doc of ['', 'guide.html']) {
    await page.goto(root + doc)
    await page.evaluate(axe.source)
    const index = await page.evaluate(() => ({
      anchors: [...document.querySelectorAll('[id]')].map((e) => e.id),
      links: [...document.links].map((a) => a.href),
    }))
    for (const id of index.anchors) anchors.add(root + doc + '#' + id)
    for (const url of index.links) links.add(url)
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: 960 })
      await page.evaluate(async () => {
        await document.fonts.ready
      })
      const issues = await page.evaluate(async () => (await axe.run()).violations.map((v) => v.id))
      assert.deepEqual(issues, [], doc + ' at ' + width + 'px: ' + issues.join(', '))
      if (!doc) {
        const tabs = page.getByRole('tab')
        assert.equal(await tabs.count(), 7)
        for (let i = 0; i < 7; i++) {
          await tabs.nth(i).click()
          const panel = page.getByRole('tabpanel')
          assert.equal(await panel.count(), 1)
          assert.equal(
            await panel.getAttribute('id'),
            await tabs.nth(i).getAttribute('aria-controls'),
          )
          await panel.locator('img').evaluate((img: HTMLImageElement) => img.decode())
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
        }
        await tabs.last().press('ArrowRight')
        assert.equal(await tabs.first().getAttribute('aria-selected'), 'true')
      }
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
      checks.push({ page: doc || 'index.html', width, axeViolations: issues, overflow: 0 })
    }
  }
  for (const url of links) {
    if (url.startsWith('https://github.com/OmarADC145/Ensay')) continue
    assert.ok(files.has(url) || anchors.has(url), 'Missing site destination: ' + url)
  }
  assert.deepEqual(errors, [])
  console.log(
    JSON.stringify({ browser: browser.version(), offline: true, checks, panels: 7 }, null, 2),
  )
} finally {
  await browser.close()
}
