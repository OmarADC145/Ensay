// Explicit opt-in. Uses a loopback llama.cpp server with a disposable API key.
import { strict as assert } from 'node:assert'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { start } from '../apps/server/index.ts'
import { infer } from '../packages/model-adapters/inference.ts'
import { observe, selectGuide, texts } from '../packages/model-adapters/guidance.ts'
import type { PageReport } from '../packages/protocol/connect.ts'

const source = process.env.ENSAY_MODEL_SOURCE
const keyFile = process.env.ENSAY_LLAMA_TEST_KEY_FILE
if (!source || !keyFile) throw Error('Set ENSAY_MODEL_SOURCE and ENSAY_LLAMA_TEST_KEY_FILE.')
const key = (await readFile(keyFile, 'utf8')).trim()
assert(key.length > 4 && !key.startsWith('sk-'))
const dir = await mkdtemp(join(tmpdir(), 'ensay-ai-'))
const app = await start(0, dir)
const browser = await chromium.launch({ chromiumSandbox: true })
try {
  const p = await browser.newPage({
    locale: 'en-US',
    reducedMotion: 'reduce',
    viewport: { width: 1360, height: 900 },
  })
  const output = process.env.ENSAY_RECEIPTS
  p.setDefaultTimeout(12000)
  const button = (name: string) => p.getByRole('button', { name, exact: true }).first()
  const capture = async (name: string) => {
    if (output) await p.screenshot({ path: join(output, name + '.png') })
  }
  const dialog = p.getByRole('dialog')
  await p.goto(app.url)
  await button('Try demo').waitFor()
  await capture('home')
  await p.setViewportSize({ width: 390, height: 844 })
  await capture('mobile')
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await p.setViewportSize({ width: 1360, height: 900 })
  await button('Try demo').click()
  await button('Explain with AI').click()
  await button('Prepare model').click()
  await button('Explain now').click()
  async function check(mode: string) {
    await dialog.getByText(/AI match/).waitFor()
    const value = await dialog.innerText()
    assert.match(value, /HTTP 422/)
    assert.match(value, /sku/)
    const ref = dialog.getByRole('button', { name: /^Event / })
    const event = await ref.innerText()
    console.log(
      JSON.stringify({
        mode,
        event,
        timing: await dialog.locator('small').innerText(),
        browser: browser.version(),
      }),
    )
    await capture('explain-' + mode)
    await ref.click()
    return event
  }
  const ref = await check('local')
  await p.getByTitle('Settings', { exact: true }).first().click()
  await dialog.getByText('AI · Local or API', { exact: true }).click()
  await button('API').click()
  await p.getByLabel('API provider').selectOption('llama')
  await p.getByText(/existing local llama.cpp/).waitFor()
  async function test(value: string) {
    await p.getByLabel('API key', { exact: true }).fill(value)
    const done = p.waitForResponse((r) => r.url().endsWith('/ai/save'))
    await button('Save key').click()
    assert((await done).ok())
    await button('Test API connection').click()
  }
  await test('invalid-for-test')
  await dialog.getByText(/API key rejected/).waitFor()
  await test(key)
  await dialog.getByText(/Received a model vector/).waitFor()
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await button('Explain with AI').click()
  await dialog.getByText('Review before sending').waitFor()
  await capture('consent')
  await button('Send approved evidence').click()
  assert.equal(await check('api'), ref)
  const id = crypto.randomUUID()
  const issues = [
    'html-has-lang',
    'image-alt',
    'button-name',
    'heading-order',
    'document-title',
    'label',
    'link-name',
    'html-lang-valid',
  ].map((id) => ({ id, nodes: 1 }))
  const report = {
    inspectionId: id,
    issues,
    layout: [{ width: 390, overflow: 110 }],
    links: [{ status: 404 }],
    swarm: {
      version: 1,
      peak: 1,
      parallelism: 1,
      agents: [
        { agent: 'mobile', checks: [{ test: 'tap', value: 2, sample: 5, unit: 'controls' }] },
        { agent: 'keyboard', checks: [{ test: 'focus', value: 1, sample: 4, unit: 'controls' }] },
        { agent: 'reader', checks: [{ test: 'clip', value: 2, sample: 10, unit: 'blocks' }] },
      ],
    },
  } as PageReport
  const cases = (['issues', 'layout', 'links'] as const).flatMap((group) =>
    report[group]!.map((_, index) =>
      observe({ kind: 'page', report: id, group, index }, [], report)!,
    ),
  )
  for (const index of [0, 1, 2])
    cases.push(observe({ kind: 'page', report: id, group: 'swarm', index }, [], report)!)
  for (const mode of ['local', 'llama'] as const) {
    const results = []
    for (const o of cases) {
      const start = performance.now()
      const vectors = await infer(
        mode,
        join(dir, 'minilm-v1'),
        texts(o),
        key,
        AbortSignal.timeout(20000),
      )
      results.push({
        fact: o.fact,
        match: !!selectGuide(o, vectors),
        ms: Math.round(performance.now() - start),
      })
    }
    console.log(JSON.stringify({ mode, results, maxRSS: process.resourceUsage().maxRSS }))
  }
} finally {
  await browser.close()
  await app.close()
  await rm(dir, { recursive: true, force: true })
}
