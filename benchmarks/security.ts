import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { start } from '../apps/server/index.ts'
import { LabClient } from '../packages/cli/client.ts'
import { verifyProof } from '../packages/evidence/index.ts'
import { securityScenario, type SecurityRevision } from '../packages/protocol/security.ts'
import { verifyRepair } from '../packages/protocol/compare.ts'
import { evaluatePolicy } from '../packages/protocol/policy.ts'

const ids = 'admin ownership key price quantity payment coupon role prompt markup history sql'
  .split(' ')
  .map((id) => 'security.v1.' + id)
const dir = await mkdtemp(join(tmpdir(), 'ensay-rules-'))
const app = await start(0, dir)
try {
  const client = new LabClient(new URL(app.url).port)
  const { id: projectId } = await client.create('Defensive controls')
  async function trial(securityRevision: SecurityRevision, replay?: string) {
    const run = await client.run({
      projectId,
      engine: 'security',
      scenario: securityScenario,
      securityRevision,
      replay,
    })
    const proof = verifyProof(await client.proof(run.id))
    assert.deepEqual(proof.manifest.run, run)
    assert.equal(run.status, securityRevision === 'defective' ? 'failed' : 'passed')
    assert.deepEqual(
      run.findings.map((f) => f.id),
      securityRevision === 'defective' ? ids : [],
    )
    const checks = run.events.filter((e) => e.kind === 'check')
    assert.deepEqual(
      checks.map((e) => e.assertion),
      ids,
    )
    return run
  }
  const healthy = await trial('healthy')
  const defective = await trial('defective')
  const repeated = await trial('defective', defective.id)
  const corrected = await trial('corrected')
  const gate = evaluatePolicy(
    corrected,
    { version: 1, engine: 'security', requireSecurity: true, requireRepair: true },
    repeated,
  )
  assert.equal(gate.decision, 'allowed')
  const controls = ids.map((id, i) => {
    const copy = structuredClone(corrected)
    copy.events.splice(2 * i, 2)
    assert.equal(verifyRepair(defective, copy), false)
    const get = (r: typeof copy) => r.events[2 * i + 1].message
    assert.equal(get(defective), get(repeated))
    assert.equal(get(healthy), get(corrected))
    assert.notEqual(get(healthy), get(defective))
    return {
      id,
      condition: defective.events[2 * i].message,
      healthy: get(healthy),
      defective: get(defective),
      reproduced: get(repeated),
      corrected: get(corrected),
      omittedCheckRejected: true,
      remediation: defective.findings[i].advice,
    }
  })
  console.log(
    JSON.stringify(
      {
        version: 1,
        fixture: 'Disposable business logic v1',
        node: process.version,
        platform: process.platform,
        gate: gate.decision,
        controls,
      },
      null,
      2,
    ),
  )
} finally {
  await app.close()
  await rm(dir, { recursive: true, force: true })
}
