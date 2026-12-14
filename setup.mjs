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
if (!process.argv.includes('--check')) {
  npm('ci')
  npm('run', 'browser')
  npm('run', 'build')
  if (!process.argv.includes('--no-start')) npm('start')
}
