import { spawnSync } from 'node:child_process'
import { mkdtempSync, copyFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import test from 'node:test'

test('setup explains missing extraction, invalid switches and unavailable npm before downloading', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'ensay setup '))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, 'setup.mjs')
  copyFileSync('setup.mjs', path)
  const launch = (file: string, args: string[], options: NodeJS.ProcessEnv = process.env) =>
    spawnSync(process.execPath, [file, ...args], {
      cwd: dir,
      encoding: 'utf8',
      env: options,
      timeout: 12000,
    })
  const incomplete = launch(path, ['--check'])
  assert.equal(incomplete.status, 1)
  assert.match(incomplete.stderr, /Extract the entire source ZIP/)
  const invalid = launch(resolve('setup.mjs'), ['--other'])
  assert.equal(invalid.status, 1)
  assert.match(invalid.stderr, /Usage/)
  const missing = launch(resolve('setup.mjs'), ['--check'], {
    ...process.env,
    Path: dir,
    PATH: dir,
  })
  assert.equal(missing.status, 1)
  assert.match(missing.stderr, /with npm/)
})
