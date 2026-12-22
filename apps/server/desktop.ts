import { attachWindow, windowPipe } from './window.ts'
import { chromium, type Download, type Page } from 'playwright'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { start } from './index.ts'

const { ENSAY_DATA: dir, ENSAY_READY: ready, ENSAY_CHROMIUM: executablePath } = process.env
if (!dir || !ready || !executablePath || !process.env.ENSAY_DESKTOP)
  throw Error('Open ENSAY from its installed shortcut.')
const pipe = windowPipe()
const app = await start(
  0,
  dir,
  () => {
    void stop(true)
  },
  pipe,
)
const exportsFolder = join(dir, '..', 'exports')
const saving = new Set<Promise<void>>()
async function exportDownload(page: Page, download: Download) {
  const url = download.url()
  const ext = download.suggestedFilename().split('.').pop()?.toLowerCase()
  const proof =
    (url.startsWith(app.url + '/api/runs/') && url.endsWith('/proof')) ||
    (url.startsWith('blob:' + app.url + '/') && ext === 'proof')
  const report =
    url.startsWith('blob:' + app.url + '/') ||
    url.startsWith('data:application/json') ||
    url.startsWith('data:text/csv;')
  if (
    !page.url().startsWith(app.url + '/') ||
    !(proof ? ext === 'proof' : report && ['json', 'txt', 'csv'].includes(ext ?? ''))
  ) {
    await download.cancel()
    return
  }
  const name = 'ensay-' + randomUUID() + '.' + ext
  let message = 'Export failed. Check local storage and try again.'
  try {
    await mkdir(exportsFolder, { recursive: true, mode: 0o700 })
    await download.saveAs(join(exportsFolder, name))
    message =
      'Saved in ' +
      (process.platform === 'win32'
        ? '%LOCALAPPDATA%\\Ensay\\exports'
        : 'the local exports folder') +
      ' · ' +
      name
  } catch {
    /* Do not show private paths from filesystem errors. */
  }
  if (page.url().startsWith(app.url + '/'))
    await page.evaluate(
      (text) => window.dispatchEvent(new CustomEvent('ensay-export', { detail: text })),
      message,
    )
}
let closing = false
let windowContext: Awaited<ReturnType<typeof chromium.launchPersistentContext>> | undefined
async function stop(update = false) {
  if (closing) return
  closing = true
  try {
    await Promise.allSettled(saving)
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
      acceptDownloads: true,
      timeout: 25000,
      serviceWorkers: 'block',
      ignoreDefaultArgs: ['--no-startup-window', 'about:blank'],
      args: [
        '--app=about:blank',
        '--host-resolver-rules=MAP * ~NOTFOUND',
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
  page.on('download', (download) => {
    const task = exportDownload(page, download)
      .catch(() => {})
      .finally(() => saving.delete(task))
    saving.add(task)
  })
  page.once('close', () => {
    void stop()
  })
  await attachWindow(page, pipe)
  await page.locator('.app .cx').waitFor({ state: 'visible', timeout: 12000 })
  if (new URL(page.url()).origin !== app.url) throw Error('Unexpected dashboard origin')
  await writeFile(ready, process.env.ENSAY_VERSION!, { mode: 0o600 })
} catch {
  await stop()
  process.exitCode = 1
}
