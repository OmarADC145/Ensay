import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { start } from '../apps/server/index.ts'
import { startDaybook } from '../apps/fixtures/daybook.ts'
import { LabClient } from '../packages/cli/client.ts'
import { flowSchema, localScenario, type Flow, type Target } from '../packages/protocol/index.ts'
import { verifyRepair } from '../packages/protocol/compare.ts'
import { verifyProof } from '../packages/evidence/index.ts'
export async function daybook() {
  const dir = await mkdtemp(join(tmpdir(), 'ensay-daybook-'))
  const app = await start(0, dir)
  const c = new LabClient(new URL(app.url).port)
  let fixture: Awaited<ReturnType<typeof startDaybook>> | undefined
  const flow = flowSchema.parse(
    JSON.parse(await readFile(new URL('../examples/flows/daybook.json', import.meta.url), 'utf8')),
  )
  const startTime = performance.now()
  try {
    const { id: projectId } = await c.create('Daybook')
    async function connect(revision: 'original' | 'patched', scope: Target['scope']) {
      const port = fixture?.port
      await fixture?.close()
      const { token } = await c.challenge(projectId)
      fixture = await startDaybook(token, revision, port)
      const target = { port: fixture.port, revision, scope, screenshots: false }
      await c.connect(projectId, target)
      return target
    }
    async function trial(expectedTarget: Target, program: Flow = flow, replay?: string) {
      const run = await c.run({
        projectId,
        scenario: localScenario(program),
        engine: 'local',
        expectedTarget,
        flow: program,
        replay,
      })
      const proof = verifyProof(await c.proof(run.id))
      assert.deepEqual(proof.manifest.run.flow, program)
      assert.equal(fixture?.writes, 0)
      return run
    }
    const basic = await connect('original', 'interact')
    await assert.rejects(trial(basic), /permissions/)
    const a = await connect('original', 'disposable')
    await c.save(projectId, flow)
    const failed = await trial(a)
    assert.equal(
      failed.findings[0]?.id,
      'local.v2.changed',
      JSON.stringify(failed.events.map((e) => e.message)),
    )
    const repeat = await trial(a, flow, failed.id)
    assert.equal(repeat.findings[0]?.id, 'local.v2.changed')
    const b = await connect('patched', 'disposable')
    const passed = await trial(b)
    assert.equal(
      passed.status,
      'passed',
      JSON.stringify([passed.findings, passed.events.map((e) => e.message)]),
    )
    assert(verifyRepair(failed, passed))
    assert(verifyRepair(repeat, passed))
    assert(
      !verifyRepair(failed, {
        ...passed,
        events: passed.events.filter((e) => e.endpoint !== 'updated'),
      }),
    )
    assert(
      !verifyRepair(failed, {
        ...passed,
        events: passed.events.map((e) => (e.decision ? { ...e, decision: 'alternative' } : e)),
      }),
    )
    assert(!verifyRepair(failed, { ...passed, target: { ...b, scope: 'interact' } }))
    const limited = await trial(b, { ...flow, actionBudget: 1 })
    assert.equal(limited.status, 'inconclusive')
    assert(!verifyRepair(failed, limited))
    return {
      fixture: 'Daybook',
      browser: passed.browser,
      environment: passed.environment,
      wallMs: Math.round(performance.now() - startTime),
      peakNodeRSSKiB: process.resourceUsage().maxRSS,
      verified: true,
      forwardedWrites: fixture?.writes,
      cases: [failed, repeat, passed, limited].map((r) => ({
        revision: r.target?.revision,
        ms: r.duration,
        status: r.status,
        findings: r.findings.map((f) => f.id),
        assertions: r.events.filter((e) => e.assertion).map((e) => [e.assertion, e.outcome]),
        network: r.events.filter((e) => e.method).map((e) => [e.method, e.resource, e.httpStatus]),
      })),
    }
  } finally {
    await fixture?.close()
    await app.close()
    await rm(dir, { recursive: true, force: true })
  }
}
if (import.meta.main) console.log(JSON.stringify(await daybook(), null, 2))
