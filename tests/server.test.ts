import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { start } from '../apps/server/index.ts'
import { openStore } from '../apps/server/storage.ts'
import { previewHost } from '../apps/server/http.ts'
import { checkout, type Project, type Run, type State } from '../packages/protocol/index.ts'

function directory(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'ensay-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

const headers = { 'X-Ensay': '1', 'Content-Type': 'application/json' }
function api(url: string) {
  return {
    get: (path: string) => fetch(url + '/api/' + path, { headers }),
    write: (path: string, data: unknown, method = 'POST') =>
      fetch(url + '/api/' + path, { method, headers, body: JSON.stringify(data) }),
    state: async (): Promise<State> => (await fetch(url + '/api/state', { headers })).json(),
  }
}

test('API rejects untrusted origins, invalid bodies, unexpected fields and paths', async (t) => {
  const app = await start(0, directory(t))
  try {
    const { url } = app
    const { get, write, state } = api(url)
    const statusWithHost = await new Promise<number | undefined>((resolve, reject) => {
      const req = request(
        url + '/api/state',
        { headers: { ...headers, Host: 'invalid.test' } },
        (res) => {
          res.resume()
          resolve(res.statusCode)
        },
      )
      req.on('error', reject)
      req.end()
    })
    assert.equal(statusWithHost, 403)
    assert.equal((await fetch(url + '/api/state')).status, 403)
    assert.equal(
      (await fetch(url + '/api/state', { headers: { ...headers, Origin: 'null' } })).status,
      403,
    )
    assert.equal(
      (await fetch(url + '/api/state', { headers: { ...headers, Origin: 'http://localhost:1' } }))
        .status,
      403,
    )
    assert.equal(
      (await fetch(url + '/api/events', { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status,
      403,
    )
    const response = await get('state')
    assert.match(response.headers.get('Content-Security-Policy') ?? '', /frame-ancestors 'none'/)
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), null)
    assert.equal((await get('shots/%2e%2e%2fsecret')).status, 400)
    assert.equal((await fetch(url + '/.env')).status, 404)
    assert.equal(
      (
        await fetch(url + '/api/projects', {
          method: 'POST',
          headers: { 'X-Ensay': '1' },
          body: '{}',
        })
      ).status,
      415,
    )
    assert.equal(
      (await fetch(url + '/api/projects', { method: 'POST', headers, body: '{' })).status,
      400,
    )
    assert.equal((await write('projects', { name: 'a'.repeat(65537) })).status, 413)
    assert.equal((await write('projects', { name: '   ' })).status, 400)
    const current = await state()
    const projectId = current.projects[0].id
    const input = { projectId, engine: 'journey', scenario: checkout }
    assert.equal((await write('runs', { ...input, target: 'untrusted' })).status, 400)
    assert.equal(
      (await write('runs', { ...input, scenario: { ...checkout, url: 'untrusted' } })).status,
      400,
    )
    assert.equal(
      (await write('runs', { ...input, scenario: { ...checkout, steps: Array(17).fill('visit') } }))
        .status,
      400,
    )
    assert.equal((await write('runs', { ...input, replay: randomUUID() })).status, 404)
    assert.equal((await write('settings', { retention: 2 }, 'PATCH')).status, 400)
    assert.equal((await state()).runs.length, 0)
  } finally {
    await app.close()
  }
})

test('Cloud preview binding requires a valid exact hostname and port', () => {
  const old = process.env.ENSAY_PREVIEW_HOST
  try {
    process.env.ENSAY_PREVIEW_HOST = 'invalid.test'
    assert.equal(previewHost(0), undefined)
    assert.throws(() => previewHost(3000), /Invalid/)
    process.env.ENSAY_PREVIEW_HOST = 'test--3000--preview.chatgpt.site'
    assert.equal(previewHost(3000), process.env.ENSAY_PREVIEW_HOST)
  } finally {
    if (old === undefined) delete process.env.ENSAY_PREVIEW_HOST
    else process.env.ENSAY_PREVIEW_HOST = old
  }
})

test('SSE and SQLite preserve project, scenarios and settings across restart', async (t) => {
  const dir = directory(t)
  const app = await start(0, dir)
  let expected: Project
  try {
    const { write } = api(app.url)
    const stream = await fetch(app.url + '/api/events', { signal: AbortSignal.timeout(5000) })
    const reader = stream.body!.getReader()
    assert.match(new TextDecoder().decode((await reader.read()).value), /data: update/)
    const project: Project = await (await write('projects', { name: 'My Lab' })).json()
    assert.match(new TextDecoder().decode((await reader.read()).value), /data: update/)
    await reader.cancel()
    assert.equal((await write('projects', { name: 'my lab' })).status, 409)
    const invalid = [
      { ...checkout, name: 'A' },
      { ...checkout, name: 'a' },
    ]
    assert.equal(
      (await write('projects/' + project.id, { scenarios: invalid }, 'PATCH')).status,
      409,
    )
    assert.equal(
      (await write('projects/' + project.id, { scenarios: [checkout] }, 'PATCH')).status,
      409,
    )
    const patch = { fixed: true, scenarios: [{ ...checkout, name: 'Custom' }] }
    expected = { ...project, ...patch }
    assert.deepEqual(await (await write('projects/' + project.id, patch, 'PATCH')).json(), expected)
    assert.equal((await write('settings', { retention: 7 }, 'PATCH')).status, 200)
    await assert.rejects(start(0, dir), /locked/)
  } finally {
    await app.close()
  }
  const reopened = await start(0, dir)
  try {
    const snapshot = await api(reopened.url).state()
    assert.equal(snapshot.retention, 7)
    assert.deepEqual(snapshot.projects[0], expected)
  } finally {
    await reopened.close()
  }
})

test('SQLite recovers interrupted runs and only purges unreferenced screenshots', (t) => {
  const dir = directory(t)
  const store = openStore(dir)
  const first = store.projects[0]
  const other = { ...first, id: randomUUID(), name: 'Another' }
  store.putProject(other)
  const run: Run = {
    version: 1,
    id: randomUUID(),
    projectId: first.id,
    started: Date.now(),
    status: 'running',
    fixed: false,
    engine: 'journey',
    scenario: checkout,
    duration: 1,
    browser: '',
    events: [],
    findings: [],
    samples: [],
  }
  store.saveRun(run)
  const bytes = Buffer.from('same image')
  const digest = store.putShot(run.id, bytes)
  const unused = store.putShot(run.id, Buffer.from('last copy'))
  const retained = { ...run, id: randomUUID(), projectId: other.id }
  store.saveRun(retained)
  assert.equal(store.putShot(retained.id, bytes), digest)
  retained.events.push({ ms: 0, kind: 'check', outcome: 'ok', message: 'Committed', shot: digest })
  store.saveRun(retained)
  const pending = store.putShot(retained.id, Buffer.from('still awaiting checkpoint'))
  for (let i = 0; i < 6; i++) store.insertRun({ ...run, id: randomUUID(), status: 'cancelled' }, 5)
  assert.equal(store.getShot(unused), undefined)
  store.close()
  const reopened = openStore(dir)
  try {
    assert.equal(reopened.runs.length, 6)
    assert.equal(reopened.runs.find((r) => r.id === retained.id)?.status, 'inconclusive')
    assert.deepEqual(reopened.getShot(digest), bytes)
    assert.equal(reopened.getShot(pending), undefined)
    reopened.removeRun(retained.id)
    assert.equal(reopened.getShot(digest), undefined)
  } finally {
    reopened.close()
  }
})

test('scheduler rejects concurrent jobs, export and deletion until cancellation settles', async (t) => {
  const app = await start(0, directory(t))
  try {
    const { get, state, write } = api(app.url)
    const projectId = (await state()).projects[0].id
    const other: Project = await (await write('projects', { name: 'Temporary' })).json()
    const input = { projectId, scenario: checkout, engine: 'load' }
    const run: Run = await (await write('runs', input)).json()
    assert.equal(run.status, 'running')
    assert.equal((await fetch(app.url + '/api/runs/' + run.id)).status, 403)
    assert.equal((await (await get('runs/' + run.id)).json()).id, run.id)
    assert.equal((await write('runs', input)).status, 409)
    assert.equal((await get('runs/' + run.id + '/proof')).status, 409)
    assert.equal((await write('runs/' + run.id, {}, 'DELETE')).status, 409)
    assert.equal((await write('projects/' + other.id, {}, 'DELETE')).status, 409)
    assert.equal((await write('cancel', {})).status, 202)
    for (let n = 0; n < 100 && (await state()).runs[0].status === 'running'; n++) await sleep(100)
    assert.equal((await state()).runs[0].status, 'cancelled')
    assert.equal((await write('runs/' + run.id, {}, 'DELETE')).status, 200)
    assert.equal((await get('runs/' + run.id)).status, 404)
    const second: Run = await (await write('runs', { ...input, projectId: other.id })).json()
    assert.equal((await write('cancel', {})).status, 202)
    for (let n = 0; n < 100 && (await state()).runs[0].status === 'running'; n++) await sleep(100)
    assert.equal((await state()).runs[0].id, second.id)
    assert.equal((await write('projects/' + other.id, {}, 'DELETE')).status, 200)
    assert.equal((await write('projects/' + other.id, {}, 'DELETE')).status, 404)
    assert.equal((await write('projects/' + projectId, {}, 'DELETE')).status, 409)
    assert.equal((await state()).runs.length, 0)
  } finally {
    await app.close()
  }
})
