import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { makeProof } from '../packages/evidence/index.ts'
import { checkout, defaultFlow, localScenario, type Run } from '../packages/protocol/index.ts'
import { evaluatePolicy, policySchema, type Policy } from '../packages/protocol/policy.ts'

const tasks = 'examples/policies/tasks.json'
const base = { version: 1, engine: 'local' } as const
const saved = 'local.v2.saved'
const projectId = randomUUID()

function taskRun(patched = true): Run {
  const flow = structuredClone(defaultFlow)
  const events: Run['events'] = []
  const at = { ms: 0, message: '' }
  for (const { id: node, op } of flow.nodes) {
    events.push({ ...at, kind: 'action', outcome: 'info', node })
    if (op === 'visit' || op === 'reload')
      events.push({
        ...at,
        kind: 'network',
        node,
        outcome: 'ok',
        resource: 'document',
        httpStatus: 200,
        method: 'GET',
      })
    events.push({
      ...at,
      kind: 'check',
      outcome: node === 'saved' && !patched ? 'error' : 'ok',
      node,
      assertion: 'local.v2.' + node,
    })
  }
  if (patched)
    events.push({ ...at, kind: 'check', assertion: 'local.v2.accessibility', outcome: 'ok' })
  return {
    version: 1,
    id: randomUUID(),
    projectId,
    engine: 'local',
    fixed: false,
    flow,
    scenario: localScenario(flow),
    browser: 'Chromium',
    events,
    target: { port: 4173, revision: patched ? 'patched' : 'original', screenshots: false },
    environment: {
      runner: '2.1',
      node: process.version,
      platform: 'linux',
      arch: 'x64',
      commit: null,
      lowResource: false,
    },
    status: patched ? 'passed' : 'failed',
    started: patched ? 200 : 1,
    duration: 100,
    findings: patched
      ? []
      : [
          {
            id: saved,
            title: '',
            detail: '',
            advice: '',
            severity: 'high',
            engine: 'Integrity',
            event: events.length - 1,
          },
        ],
    samples: [
      { ms: 1, latency: 10, ok: true },
      { ms: 2, latency: 20, ok: true },
    ],
  }
}

test('policy inputs are versioned, strict, bounded and specific to the engine', async () => {
  for (const file of ['checkout', 'tasks', 'stock'])
    policySchema.parse(JSON.parse(await readFile('examples/policies/' + file + '.json', 'utf8')))
  for (const partial of [
    { version: 2 },
    { command: 'run' },
    { scenario: checkout },
    { assertions: [saved, saved] },
    { assertions: ['bad id'] },
    { minSamples: 0 },
    { maxP95Ms: -1 },
    { maxDurationMs: Infinity },
    { blockAt: 'all' },
    { requireSecurity: true },
    { engine: 'load', requireRepair: true },
    { visual: [{ assertion: saved, sha256: 'abc' }] },
  ])
    assert.equal(policySchema.safeParse({ ...base, ...partial }).success, false)
})

test('policy preserves failed and incomplete outcomes, records event indexes and verifies a matching original', async () => {
  const original = taskRun(false),
    patched = taskRun()
  const policy = policySchema.parse(JSON.parse(await readFile(tasks, 'utf8')))
  assert.equal(evaluatePolicy(patched, policy, original).decision, 'allowed')
  assert.equal(evaluatePolicy(patched, policy).decision, 'inconclusive')
  assert.equal(
    evaluatePolicy(patched, policy, { ...original, projectId: randomUUID() }).decision,
    'inconclusive',
  )
  assert.equal(evaluatePolicy(patched, policy, { ...original, findings: [] }).decision, 'blocked')
  const failed = evaluatePolicy(original, policy)
  assert.equal(failed.decision, 'blocked')
  assert.deepEqual(failed.conditions.find((c) => c.rule === 'assertion.' + saved)?.events, [
    original.findings[0].event,
  ])
  for (const status of ['cancelled', 'inconclusive'] as const)
    assert.equal(evaluatePolicy({ ...patched, status }, policy, original).decision, 'inconclusive')
  for (const mutate of [
    (r: Run) => r.events.pop(),
    (r: Run) => r.events.splice(1, 1),
    (r: Run) => {
      r.events.find((e) => e.assertion === saved)!.outcome = 'info'
    },
    (r: Run) => r.flow!.seed++,
    (r: Run) => {
      r.engine = 'journey'
    },
  ]) {
    const run = taskRun()
    mutate(run)
    assert.equal(evaluatePolicy(run, { ...policy, requireRepair: false }).decision, 'inconclusive')
  }
})

test('sample, duration, severity and exact screenshot conditions report their own observations', () => {
  const run = taskRun()
  run.samples = Array.from({ length: 20 }, (_, i) => ({ ms: 0, ok: true, latency: 20 - i }))
  const budgets: Policy = { ...base, maxP95Ms: 19, maxDurationMs: 100, minSamples: 20 }
  assert.equal(evaluatePolicy(run, budgets).decision, 'allowed')
  const over = evaluatePolicy(run, { ...budgets, maxP95Ms: 18, maxDurationMs: 99 })
  assert.deepEqual(
    over.conditions.filter((c) => c.decision === 'blocked').map((c) => [c.rule, c.observed]),
    [
      ['maxP95Ms', 19],
      ['maxDurationMs', 100],
    ],
  )
  assert.equal(evaluatePolicy(run, { ...budgets, minSamples: 21 }).decision, 'inconclusive')
  assert.equal(evaluatePolicy({ ...run, samples: [] }, budgets).decision, 'inconclusive')
  const dirty = structuredClone(run)
  dirty.samples[0].ok = false
  assert.equal(evaluatePolicy(dirty, base).decision, 'blocked')
  run.findings = [{ ...taskRun(false).findings[0], severity: 'medium', engine: 'Accessibility' }]
  assert.equal(evaluatePolicy(run, { ...base, blockAt: 'medium' }).decision, 'blocked')
  assert.equal(evaluatePolicy(run, { ...base, requireAccessibility: true }).decision, 'blocked')
  run.findings = []
  const sha256 = 'a'.repeat(64)
  const visual = [{ assertion: saved, sha256 }]
  assert.equal(evaluatePolicy(run, { ...base, visual }).decision, 'inconclusive')
  run.target!.screenshots = true
  const check = run.events.find((e) => e.assertion === saved)!
  check.shot = sha256
  assert.equal(evaluatePolicy(run, { ...base, visual }).decision, 'allowed')
  check.shot = 'b'.repeat(64)
  assert.equal(evaluatePolicy(run, { ...base, visual }).decision, 'blocked')
})

test('Orbit gates require ordered checks, repeated passive observations and an explicit accessibility scan', () => {
  const run = taskRun()
  delete run.flow
  delete run.target
  run.scenario = { ...checkout, steps: ['visit', 'reload'] }
  run.engine = 'journey'
  run.events = []
  const at = { ms: 0, message: '' }
  for (const step of run.scenario.steps) {
    run.events.push(
      { ...at, kind: 'action', outcome: 'info', step },
      { ...at, kind: 'check', outcome: 'ok', assertion: 'orbit.v1.policy' },
      {
        ...at,
        kind: 'check',
        outcome: 'ok',
        assertion: 'orbit.v1.' + step,
        step,
        shot: 'a'.repeat(64),
      },
    )
  }
  run.events.push({ ...at, kind: 'check', outcome: 'ok', assertion: 'orbit.v1.accessibility' })
  const policy: Policy = {
    version: 1,
    engine: 'journey',
    requireSecurity: true,
    requireAccessibility: true,
  }
  assert.equal(evaluatePolicy(run, policy).decision, 'allowed')
  const finding = {
    ...taskRun(false).findings[0],
    event: 1,
    severity: 'medium' as const,
    engine: 'Security' as const,
  }
  assert.equal(evaluatePolicy({ ...run, findings: [finding] }, policy).decision, 'blocked')
  const noAudit = structuredClone(run)
  noAudit.events.pop()
  noAudit.scenario.accessibility = false
  assert.equal(evaluatePolicy(noAudit, policy).decision, 'inconclusive')
  run.events[4].outcome = 'error'
  assert.equal(evaluatePolicy(run, policy).decision, 'blocked')
  run.events.splice(4, 1)
  assert.equal(evaluatePolicy(run, policy).decision, 'inconclusive')
})

function cli(port: string, expected: number, ...args: string[]) {
  return new Promise<Record<string, unknown>>((resolve, reject) => {
    execFile(
      process.execPath,
      ['packages/cli/index.ts', ...args],
      { env: { ...process.env, ENSAY_PORT: port }, timeout: 15000 },
      (err, out, log) => {
        try {
          assert.equal(err?.code ?? 0, expected, log || out)
          assert.equal(expected === 1 ? out : log, '')
          resolve(JSON.parse(expected === 1 ? log : out))
        } catch (error) {
          reject(error)
        }
      },
    )
  })
}

test('offline validation enforces file bounds, scope and strict schemas without echoing input', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'ensay-validate-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const file = join(dir, 'input.json')
  const flow = 'examples/flows/tasks.json'
  await cli('invalid', 0, 'validate-policy', tasks)
  const checked = await cli('invalid', 0, 'validate', flow, '--scope', 'interact')
  assert.equal(checked.steps, 5)
  assert.deepEqual(checked.compatibleScopes, ['interact', 'disposable'])
  await cli('invalid', 1, 'validate', flow, '--scope', 'inspect')
  await writeFile(file, JSON.stringify(checkout))
  assert.equal((await cli('invalid', 0, 'validate', file)).engine, 'journey')
  await writeFile(file, JSON.stringify({ ...defaultFlow, 'private text': 'do not echo' }))
  const message = await cli('invalid', 1, 'validate', file)
  assert.doesNotMatch(JSON.stringify(message), /private text|do not echo/)
  await writeFile(file, Buffer.from([255]))
  await cli('invalid', 1, 'validate', file)
  await writeFile(file, ' '.repeat(16385))
  await cli('invalid', 1, 'validate-policy', file)
  await cli('invalid', 1, 'validate', dir)
})

test('CLI reads retained evidence only and separates allowed, blocked, inconclusive and misuse', async (t) => {
  const original = taskRun(false),
    patched = taskRun()
  const requests: string[] = []
  const server = createServer((req, res) => {
    requests.push(req.method + ' ' + req.url)
    const run = [original, patched].find((r) => req.url === '/api/runs/' + r.id)
    res.writeHead(run ? 200 : 404, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(run ?? {}))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.close()
  })
  const addr = server.address()
  assert(addr && typeof addr === 'object')
  const port = String(addr.port)
  const gate = ['gate', patched.id, '--policy', tasks]
  await cli(port, 1, ...gate, '--require', saved)
  await cli(port, 1, ...gate, '--policy', tasks)
  await cli(port, 1, 'gate', patched.id, '--baseline', original.id)
  assert.equal(requests.length, 0)
  assert.equal((await cli(port, 0, ...gate, '--baseline', original.id)).decision, 'allowed')
  assert.equal((await cli(port, 3, ...gate)).decision, 'inconclusive')
  assert.equal((await cli(port, 2, 'gate', original.id, '--policy', tasks)).decision, 'blocked')
  assert(requests.every((s) => s.startsWith('GET /api/runs/')))
})

test('the CLI compares visual digests from the verified capsule and rejects corrupt bytes', async (t) => {
  const run = taskRun()
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
  )
  const sha256 = createHash('sha256').update(png).digest('hex')
  run.target!.screenshots = true
  run.events.find((e) => e.assertion === saved)!.shot = sha256
  const proof = makeProof(run, () => png)
  const dir = await mkdtemp(join(tmpdir(), 'ensay-visual-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const file = join(dir, 'visual.json')
  await writeFile(file, JSON.stringify({ ...base, visual: [{ assertion: saved, sha256 }] }))
  const server = createServer((req, res) => {
    if (req.url !== '/api/runs/' + run.id + '/proof') res.writeHead(404)
    res.end(proof)
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.close()
  })
  const addr = server.address()
  assert(addr && typeof addr === 'object')
  const gate = ['gate', run.id, '--policy', file]
  assert.equal((await cli(String(addr.port), 0, ...gate)).decision, 'allowed')
  proof[proof.indexOf(png.toString('base64'))] ^= 1
  await cli(String(addr.port), 1, ...gate)
})
