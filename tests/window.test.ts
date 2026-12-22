import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { request } from 'node:http'
import { chromium } from 'playwright'
import { attachWindow, windowPipe } from '../apps/server/window.ts'
import { start } from '../apps/server/index.ts'
import { site } from './zip-fixture.ts'
import { publicFixture } from './connect-fixture.ts'

test('desktop needs no TCP dashboard, authenticates the pipe and only handles the app frame', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'ensay-window-'))
  const pipe = windowPipe()
  const app = await start(0, dir, undefined, pipe)
  t.after(async () => {
    await app.close()
    await rm(dir, { recursive: true, force: true })
  })
  const status = (headers: Record<string, string>) =>
    new Promise<number | undefined>((resolve, reject) => {
      const req = request(
        {
          socketPath: pipe.path,
          path: '/api/state',
          headers: { host: 'ensay.invalid', 'x-ensay': '1', ...headers },
        },
        (res) => {
          res.resume()
          resolve(res.statusCode)
        },
      )
      req.on('error', reject)
      req.end()
    })
  const trusted = { 'x-ensay-window': pipe.nonce }
  assert.equal(await status({}), 403)
  assert.equal(await status({ ...trusted, origin: 'https://untrusted.invalid' }), 403)
  assert.equal(await status({ ...trusted, host: '127.0.0.1:3000' }), 403)
  assert.equal(await status(trusted), 200)
  assert.equal(app.url, 'https://ensay.invalid')
  const browser = await chromium.launch({
    chromiumSandbox: true,
    args: ['--host-resolver-rules=MAP * ~NOTFOUND'],
  })
  t.after(() => browser.close())
  const page = await browser.newPage({ serviceWorkers: 'block' })
  page.setDefaultTimeout(10000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.name))
  const requests: string[] = []
  page.on('request', (r) => requests.push(r.url()))
  await attachWindow(page, pipe)
  const field = page.getByLabel('Website URL')
  await field.waitFor()
  assert.deepEqual(
    await page.evaluate(async () => {
      const data = await (await fetch('/api/state', { headers: { 'X-Ensay': '1' } })).json()
      return [data.lab, data.runs.length, window.isSecureContext]
    }),
    ['', 0, true],
  )
  assert(!requests.some((s) => s.includes('/events') || !s.startsWith(app.url + '/')))
  const fixture = publicFixture(t)
  await field.fill('store.example.org')
  await page.getByRole('button', { name: 'New run', exact: true }).click()
  await page.getByText('store.example.org · HTTP', { exact: false }).waitFor()
  assert.equal(fixture.calls.length, 2)
  const zip = site({
    'index.html':
      '<html lang="en"><title>Shop</title><main><h1>Shop</h1><a href="/catalogue">Products</a></main>',
  })
  await page
    .getByLabel('Static ZIP')
    .setInputFiles({ name: 'shop.zip', mimeType: 'application/zip', buffer: zip })
  await page.getByText(/Local ZIP · Static/).waitFor()
  assert.equal(fixture.calls.length, 2)
  await page.getByRole('navigation').getByText('Security lab').click()
  await page.getByRole('heading', { name: 'Security lab', exact: true }).waitFor()
  assert.deepEqual(errors, [])
})
