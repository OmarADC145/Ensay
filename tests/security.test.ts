import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { start } from '../apps/server/index.ts'
import { LabClient, gate } from '../packages/cli/client.ts'
import { securityScenario, rules } from '../packages/protocol/security.ts'
import { runInput } from '../packages/protocol/index.ts'
import { verifyRepair } from '../packages/protocol/compare.ts'
import { evaluatePolicy, policySchema, type Policy } from '../packages/protocol/policy.ts'
import { agentSummary, completedRunSchema, verifyProof } from '../packages/evidence/index.ts'

const policy: Policy = {
  version: 1,
  engine: 'security',
  requireRepair: true,
  requireSecurity: true,
}
test('Security lab is closed to custom scenarios, connected targets and remote options', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'security-'))
  const app = await start(0, dir)
  t.after(async () => {
    await app.close()
    await rm(dir, { recursive: true, force: true })
  })
  const c = new LabClient(new URL(app.url).port)
  const { id: projectId } = await c.create('Synthetic only')
  const base = { projectId, engine: 'security', scenario: securityScenario } as const
  assert.equal(runInput.safeParse({ ...base, host: 'external' }).success, false)
  assert.equal(policySchema.safeParse({ ...policy, maxP95Ms: 2 }).success, false)
  await assert.rejects(c.run(base), /security revision/)
  await assert.rejects(
    c.run({ ...base, securityRevision: 'healthy', scenario: { ...securityScenario, seed: 0 } }),
    /security revision/,
  )
  await assert.rejects(
    c.run({
      ...base,
      securityRevision: 'healthy',
      expectedTarget: { port: 4173, revision: 'test', screenshots: false },
    }),
    /security revision/,
  )
  await assert.rejects(
    c.run({ ...base, engine: 'journey', securityRevision: 'healthy' }),
    /security revision/,
  )
  assert.equal((await c.state()).runs.length, 0)
})
test('Only a complete recorded correction can clear the twelve defensive checks', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'security-'))
  const app = await start(0, dir)
  t.after(async () => {
    await app.close()
    await rm(dir, { recursive: true, force: true })
  })
  const port = new URL(app.url).port
  const c = new LabClient(port)
  const { id: projectId } = await c.create('Synthetic only')
  const base = { projectId, engine: 'security', scenario: securityScenario } as const
  const broken = await c.run({ ...base, securityRevision: 'defective' })
  const healthy = await c.run({ ...base, securityRevision: 'healthy' })
  const corrected = await c.run({ ...base, securityRevision: 'corrected' })
  assert.equal(broken.findings.length, 12)
  assert.equal(healthy.status, 'passed')
  assert.equal(verifyRepair(broken, healthy), false)
  assert.equal(verifyRepair(broken, corrected), true)
  assert.equal(evaluatePolicy(broken, policy).decision, 'blocked')
  assert.equal(evaluatePolicy(corrected, policy).decision, 'inconclusive')
  assert.equal(evaluatePolicy(corrected, policy, broken).decision, 'allowed')
  for (const [index, rule] of rules.entries()) {
    const check = 2 * index + 1
    assert.equal(broken.findings[index].event, check)
    assert.equal(broken.findings[index].id, rule.id)
    assert.equal(corrected.events[check].outcome, 'ok')
    const missing = structuredClone(corrected)
    missing.events.splice(check - 1, 2)
    assert.equal(verifyRepair(broken, missing), false)
    assert.equal(completedRunSchema.safeParse(missing).success, false)
    assert.equal(gate(missing).passed, false)
    assert.notEqual(evaluatePolicy(missing, policy, broken).decision, 'allowed')
    const swapped = structuredClone(corrected)
    swapped.events[check].sourceEvent = check
    assert.equal(completedRunSchema.safeParse(swapped).success, false)
  }
  const altered = structuredClone(broken)
  altered.events[1].message += ' unrelated text'
  assert.equal(completedRunSchema.safeParse(altered).success, false)
  assert.equal(verifyRepair(altered, corrected), false)
  const capsule = await c.proof(broken.id)
  const summary = agentSummary(verifyProof(capsule))
  assert.equal(summary.controls?.length, 12)
  assert.equal(summary.controls?.[5].observed, 'settled 1, invalid accepted 6')
  assert.equal(capsule.includes('ENSAY_TEST_CANARY'), false)
  assert.deepEqual(verifyProof(capsule).manifest.run, broken)
  const path = join(dir, 'baseline.proof')
  await writeFile(path, capsule)
  const command = async (...args: string[]) =>
    JSON.parse(
      (
        await promisify(execFile)(process.execPath, ['packages/cli/index.ts', ...args], {
          env: { ...process.env, ENSAY_PORT: port },
          timeout: 12000,
        })
      ).stdout,
    )
  const repeat = await command('reproduce', path, '--project', projectId)
  assert.equal(repeat.securityRevision, 'defective')
  assert.equal(repeat.findings, 12)
  const candidate = await command('security', 'corrected', '--project', projectId)
  const report = await command(
    'gate',
    candidate.id,
    '--policy',
    'examples/policies/security.json',
    '--baseline',
    repeat.id,
  )
  assert.equal(report.decision, 'allowed')
})
