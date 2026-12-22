// Run with "node setup.mjs" from an extracted source archive or checkout.
/* global process, console, URL */
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const fail = (message) => {
  console.error('\nENSAY stopped. ' + message + '\nSee docs/INSTALL.md for recovery steps.')
  process.exit(1)
}
const [major, minor] = process.versions.node.split('.').map(Number)
if (major < 24 || (major === 24 && minor < 15)) {
  fail(
    'Found Node ' +
      process.version +
      '. Install Node.js 24 LTS (24.15 or newer) with npm from https://nodejs.org/ and reopen the terminal.',
  )
}
if (process.getuid?.() === 0) fail('Use a regular user account for Chromium sandboxing.')
process.chdir(fileURLToPath(new URL('.', import.meta.url)))
const mode = process.argv[2]
if (
  process.argv.length > 3 ||
  (mode && !['--check', '--doctor', '--no-start', '--start', '--repair'].includes(mode))
) {
  fail('Usage: node setup.mjs [--check | --doctor | --no-start | --start | --repair]')
}
if (!existsSync('package-lock.json') || !existsSync('apps/server/index.ts')) {
  fail('Extract the entire source ZIP to a writable folder before running setup.')
}
function npm(args, recovery) {
  // Only internal constant arguments reach the Windows npm.cmd launcher.
  const result = spawnSync('npm', args, { stdio: 'inherit', shell: process.platform === 'win32' })
  if (result.status !== 0) fail(recovery)
}
console.log(
  'ENSAY · ' + process.platform + ' / ' + process.arch + ' · Node ' + process.version + ' · npm',
)
npm(
  ['--version'],
  'Install Node.js 24 LTS with npm from https://nodejs.org/ and reopen the terminal.',
)

const stamp = 'node_modules/.ensay-ready'
const expected = createHash('sha256')
  .update(readFileSync('package-lock.json'))
  .update(process.platform + process.arch + major)
  .digest('hex')
function installed() {
  try {
    return (
      readFileSync(stamp, 'utf8') === expected &&
      [
        'apps/dashboard/dist/index.html',
        'apps/fixtures/desk/dist/index.html',
        'node_modules/playwright/package.json',
      ].every((file) => existsSync(file))
    )
  } catch {
    return false
  }
}
async function checkBrowser() {
  let browser
  let ok
  try {
    const { chromium } = await import('playwright')
    browser = await chromium.launch({ chromiumSandbox: true, timeout: 12000 })
    const context = await browser.newContext({ offline: true, serviceWorkers: 'block' })
    const page = await context.newPage()
    await page.setContent('<title>ENSAY</title>')
    ok = (await page.title()) === 'ENSAY'
    if (ok)
      console.log('Offline Chromium ' + browser.version() + ' started with sandbox requested.')
  } catch {
    ok = false
  } finally {
    await browser?.close()
  }
  if (!ok)
    fail(
      'Sandboxed Chromium could not start. Check OS libraries and run node setup.mjs --repair with internet access. Keep browser and OS protections enabled.',
    )
}
if (mode === '--check')
  console.log(
    installed()
      ? 'Setup complete. Use node setup.mjs to reopen.'
      : 'Prerequisites found. Run node setup.mjs to finish installation.',
  )
else if (mode === '--doctor') await checkBrowser()
else {
  const install = mode === '--repair' || mode === '--no-start' || !installed()
  if (mode === '--start' && install)
    fail('Setup is incomplete or outdated. Run node setup.mjs first.')
  if (install) {
    console.log(
      'First setup or repair needs internet for npm packages and Chromium. No AI models are downloaded.',
    )
    rmSync(stamp, { force: true })
    console.log('[1/4] Installing pinned packages…')
    npm(
      ['ci', '--no-audit', '--no-fund'],
      'Check your connection, free disk space and write access. Close other copies of ENSAY, then run node setup.mjs again.',
    )
    console.log('[2/4] Installing the Chromium test browser…')
    npm(
      ['run', 'browser'],
      'Check your internet connection and the Playwright download service. Retry with node setup.mjs.',
    )
    console.log('[3/4] Building the dashboard and offline demo…')
    npm(
      ['run', 'build'],
      'Build failed. Check free space and the error above, then run node setup.mjs --repair.',
    )
  }
  console.log(
    install
      ? '[4/4] Checking the browser offline…'
      : 'Reopening installed copy · checking the browser offline…',
  )
  await checkBrowser()
  if (install) writeFileSync(stamp, expected)
  if (mode !== '--no-start') {
    console.log(
      'Starting ENSAY. Open the address below in your browser. Keep this window open. Press Ctrl+C to stop.',
    )
    const { start } = await import('./apps/server/index.ts')
    try {
      const app = await start(Number(process.env.ENSAY_PORT ?? process.env.PORT ?? 3000))
      console.log('ENSAY  ' + app.url)
      process.once('SIGINT', () => void app.close())
      process.once('SIGTERM', () => void app.close())
    } catch (error) {
      fail(
        error.code === 'EADDRINUSE'
          ? 'The dashboard port is in use. Close the other instance or choose a free ENSAY_PORT.'
          : 'Could not open the local dashboard. Close any other ENSAY process and check folder permissions, data version and port. Keep your .ensay folder.',
      )
    }
  }
}
