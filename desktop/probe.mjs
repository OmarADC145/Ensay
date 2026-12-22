// Injected only into the Linux rehearsal window. Never shipped in Windows builds.
import console from 'node:console'
import { Buffer } from 'node:buffer'
import process from 'node:process'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, writeFileSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
export async function check(page) {
  await delay(500)
  const dir = process.env.ENSAY_TEST_FILES
  const version = process.env.ENSAY_VERSION
  const button = (name) => page.getByRole('button', { name, exact: true }).first()
  const dialog = page.getByRole('dialog')
  const settings = () => page.getByTitle('Settings', { exact: true }).first().click()
  const read = (path, method = 'GET') =>
    page.evaluate(
      async ({ path, method }) =>
        (
          await globalThis.fetch('/api/' + path, {
            headers: { 'X-Ensay': '1', 'Content-Type': 'application/json' },
            method,
            body: method === 'POST' ? '{}' : undefined,
          })
        ).json(),
      { path, method },
    )
  assert.equal(new globalThis.URL(page.url()).origin, 'https://ensay.invalid')
  const file = (name) => page.getByLabel('Signed installer').setInputFiles(join(dir, name + '.exe'))
  const snapshot = async () => {
    const state = await read('state')
    const run = state.runs[0]
    assert.equal(run.status, 'failed')
    const finding = run.findings.find((f) => f.id === 'checkout-contract')
    const shot = run.events[finding.event].shot
    const digest = await page.evaluate(async (hash) => {
      const bytes = await (await globalThis.fetch('/api/shots/' + hash)).arrayBuffer()
      return Array.from(
        new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes)),
        (v) => v.toString(16).padStart(2, '0'),
      ).join('')
    }, shot)
    assert.equal(digest, shot)
    const ai = await read('ai/status', 'POST')
    assert.equal(ai.provider, 'llama')
    assert(ai.local)
    const folder = join(process.env.ENSAY_TEST_ROOT, 'exports')
    const files = readdirSync(folder)
    assert.equal(files.length, 1)
    const content = readFileSync(join(folder, files[0]))
    assert(content.length > 5000 && content.includes(Buffer.from(run.id)))
    return {
      proof: createHash('sha256').update(content).digest('hex'),
      project: state.projects[0].id,
      run: run.id,
      event: finding.event,
      shot,
      provider: ai.provider,
      prepared: ai.local,
    }
  }
  page.setDefaultTimeout(15000)
  console.error('Desktop ready', version)
  const first = join(dir, 'before')
  const recovery = join(dir, 'recover')
  if (version === 'A') {
    await button('Try demo').click()
    await button('Explain with AI').click()
    await button('Prepare model').click()
    await button('Explain now').click()
    await dialog.getByText(/AI match/).waitFor()
    await dialog.getByRole('button', { name: /^Event / }).click()
    await page.getByRole('link', { name: 'Export proof' }).click()
    await page.getByText(/Saved in the local exports folder/).waitFor()
    await page.getByRole('button', { name: 'Dismiss export notice' }).click()
    await settings()
    await dialog.getByText('AI · Local or API', { exact: true }).click()
    await button('API').click()
    await page.getByLabel('API provider').selectOption('llama')
    await page.getByText(/existing local llama.cpp/).waitFor()
    writeFileSync(first, JSON.stringify(await snapshot()))
  } else {
    assert.equal(version, 'B')
    const data = await snapshot()
    assert.deepEqual(data, JSON.parse(readFileSync(first)))
    if (existsSync(recovery)) {
      writeFileSync(
        join(dir, 'success'),
        JSON.stringify({
          tested: 'Linux app window',
          upgrade: 'A to B',
          rollback: 'C to B',
          sameEvidence: true,
          tamperRejected: true,
          truncationRejected: true,
          downgradeRejected: true,
          ...data,
        }),
      )
      await page.close()
      return
    }
    await settings()
  }
  await dialog.locator('summary').filter({ hasText: 'Updates' }).click()
  for (const sample of version === 'A' ? ['short', 'tamper'] : ['A']) {
    const wait = page.waitForResponse((r) => r.url().endsWith('/update/stage'))
    await file(sample)
    assert.equal((await wait).status(), 422)
    await dialog.getByText(/untrusted or older/).waitFor()
  }
  const next = version === 'A' ? 'B' : 'C'
  if (next === 'C') writeFileSync(recovery, 'yes')
  await file(next)
  await dialog.getByText('Verified package · ' + next).waitFor()
  await button('Update and restart').scrollIntoViewIfNeeded()
  if (next === 'B' && process.env.ENSAY_RECEIPTS)
    await page.screenshot({ path: join(process.env.ENSAY_RECEIPTS, 'update.png') })
  await button('Update and restart')
    .click()
    .catch(() => {})
}
