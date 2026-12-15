// Run with "node setup.mjs" from an extracted source archive or checkout.
/* global process, console, URL */
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const [major, minor] = process.versions.node.split('.').map(Number)
if (major < 24 || (major === 24 && minor < 15) || process.getuid?.() === 0) {
  console.error('ENSAY requires Node.js 24.15+ and a regular user account for Chromium sandboxing.')
  process.exit(1)
}
process.chdir(fileURLToPath(new URL('.', import.meta.url)))
function npm(...args) {
  const options = { stdio: 'inherit', shell: process.platform === 'win32' }
  // Only internal constant arguments reach the Windows npm.cmd launcher.
  const result = spawnSync('npm', args, options)
  if (result.status !== 0) {
    console.error(
      'Could not run npm ' + args.join(' ') + '. Check Node/npm and see docs/INSTALL.md.',
    )
    process.exit(result.status ?? 1)
  }
}
console.log(
  'ENSAY · ' + process.platform + ' / ' + process.arch + ' · Node ' + process.version + ' · npm',
)
npm('--version')
const mode = process.argv[2]
if (
  process.argv.length > 3 ||
  (mode && !['--check', '--doctor', '--no-start', '--start'].includes(mode))
) {
  console.error('Usage: node setup.mjs [--check | --doctor | --no-start | --start]')
  process.exit(1)
}
async function checkBrowser() {
  let browser
  try {
    const { chromium } = await import('playwright')
    browser = await chromium.launch({ chromiumSandbox: true, timeout: 12000 })
    const context = await browser.newContext({ offline: true, serviceWorkers: 'block' })
    const page = await context.newPage()
    await page.setContent('<title>ENSAY</title>')
    if ((await page.title()) !== 'ENSAY') throw Error()
    console.log('Offline Chromium ' + browser.version() + ' started with sandbox requested.')
  } catch {
    console.error(
      'Could not start sandboxed Chromium. Check npm ci, npm run browser and your OS libraries. See docs/INSTALL.md.',
    )
    process.exitCode = 1
  } finally {
    await browser?.close()
  }
}
if (mode === '--doctor') await checkBrowser()
else if (mode === '--start') npm('start')
else if (mode !== '--check') {
  npm('ci', '--no-audit', '--no-fund')
  npm('run', 'browser')
  npm('run', 'build')
  await checkBrowser()
  if (!process.exitCode && mode !== '--no-start') npm('start')
}
