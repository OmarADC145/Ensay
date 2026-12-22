import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startFixture } from '../apps/fixtures/index.ts'
import { start } from '../apps/server/index.ts'

test('CLI connects an authorized project, reproduces a failure and gates an independent repair', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'ensay-cli-'))
  const app = await start(0, dir)
  let fixture: Awaited<ReturnType<typeof startFixture>> | undefined
  t.after(async () => {
    await fixture?.close()
    await app.close()
    await rm(dir, { recursive: true, force: true })
  })
  const env = { ...process.env, ENSAY_PORT: new URL(app.url).port }
  const command = (code: number, ...args: string[]) =>
    new Promise<Record<string, unknown>>((resolve, reject) => {
      execFile(
        process.execPath,
        ['packages/cli/index.ts', ...args],
        { env, timeout: 75000 },
        (err, out, log) => {
          if ((err?.code ?? 0) !== code)
            return reject(
              Error(args[0] + ' expected ' + code + ' received ' + (err?.code ?? 0) + ' ' + log),
            )
          try {
            resolve(JSON.parse(code === 1 ? log : out))
          } catch (error) {
            reject(error)
          }
        },
      )
    })
  const { id: project } = await command(0, 'create', 'Field notes')
  assert(typeof project === 'string')
  const id = project
  async function connect(revision: 'original' | 'patched', port?: number) {
    const { token } = await command(0, 'challenge', id)
    assert(typeof token === 'string')
    await fixture?.close()
    fixture = await startFixture('tasks', token, revision, port)
    const project = await command(
      0,
      'connect',
      id,
      '--port',
      String(fixture.port),
      '--revision',
      revision,
    )
    assert(!JSON.stringify(project).includes(token))
    return fixture.port
  }
  const port = await connect('original')
  assert.deepEqual(await command(0, 'health', id), { ok: true })
  const tasks = 'examples/flows/tasks.json'
  await command(0, 'save', id, tasks)
  await command(1, 'run', '--project', id, '--load')
  const a = await command(2, 'run', '--project', id, '--gate')
  assert(typeof a.id === 'string')
  assert.equal(a.status, 'failed')
  const path = join(dir, 'case.proof')
  await command(0, 'export', a.id, path)
  assert.equal((await command(0, 'verify', path)).integrity, 'verified')
  assert.equal((await command(0, 'handoff', path)).proofVersion, 2)
  await command(1, 'reproduce', path)
  await command(0, 'save', id, 'examples/flows/guide.json')
  await command(1, 'reproduce', path, '--project', id)
  await command(0, 'save', id, tasks)
  const repeat = await command(0, 'reproduce', path, '--project', id)
  assert.equal(repeat.status, 'failed')
  await connect('patched', port)
  await command(1, 'reproduce', path, '--project', id)
  const b = await command(
    0,
    'run',
    '--project',
    id,
    '--scenario',
    tasks,
    '--gate',
    '--require',
    'local.v2.saved',
  )
  assert(typeof b.id === 'string')
  assert.equal((await command(0, 'inspect', b.id)).status, 'passed')
  assert.equal((await command(0, 'gate', b.id, '--require', 'local.v2.saved')).passed, true)
  assert.equal(
    (await command(2, 'gate', b.id, '--require', 'local.v2.saved', '--require', 'local.v2.missing'))
      .passed,
    false,
  )
  assert.equal((await command(0, 'compare', a.id, b.id, '--gate')).repairVerified, true)
  assert.equal((await command(2, 'compare', b.id, a.id, '--gate')).repairVerified, false)
})
