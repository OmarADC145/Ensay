import { chromium } from 'playwright'
import { join } from 'node:path'
import { writeFile } from 'node:fs/promises'
import { start } from './index.ts'

const { ENSAY_DATA: dir, ENSAY_READY: ready, ENSAY_CHROMIUM: executablePath } = process.env
if (!dir || !ready || !executablePath || !process.env.ENSAY_DESKTOP)
  throw Error('Open ENSAY from its installed shortcut.')
const app = await start(32189, dir, () => {
  void stop(true)
})
let closing = false
let windowContext: Awaited<ReturnType<typeof chromium.launchPersistentContext>> | undefined
async function stop(update = false) {
  if (closing) return
  closing = true
  try {
    await windowContext?.close().catch(() => {})
    await app.close()
    process.exitCode = update ? 42 : 0
  } catch {
    process.exitCode = 1
  }
}
try {
  const context = (windowContext = await chromium.launchPersistentContext(
    join(dir, '..', 'profile'),
    {
      executablePath,
      headless: false,
      chromiumSandbox: true,
      viewport: null,
      timeout: 25000,
      serviceWorkers: 'block',
      ignoreDefaultArgs: ['--no-startup-window', 'about:blank'],
      args: [
        '--app=' + app.url,
        '--window-size=1340,910',
        '--disable-background-networking',
        '--disable-sync',
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-session-crashed-bubble',
      ],
    },
  ))
  context.on('close', () => {
    void stop()
  })
  const page = context.pages()[0] ?? (await context.waitForEvent('page', { timeout: 10000 }))
  page.once('close', () => {
    void stop()
  })
  if (page.url() === 'about:blank') await page.goto(app.url)
  await page.locator('.app .cx').waitFor({ state: 'visible', timeout: 12000 })
  if (new URL(page.url()).origin !== app.url) throw Error('Unexpected dashboard origin')
  await writeFile(ready, process.env.ENSAY_VERSION!, { mode: 0o600 })
} catch {
  await stop()
  process.exitCode = 1
}
