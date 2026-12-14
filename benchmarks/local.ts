// ProofBench's local-app suite drives the same HTTP API as the dashboard.
// All apps and markers are temporary. This program accepts no external targets.
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { availableParallelism, cpus, tmpdir } from 'node:os'
import { join } from 'node:path'
import { startFixture } from '../apps/fixtures/index.ts'
import { start } from '../apps/server/index.ts'
import { gate, LabClient } from '../packages/cli/client.ts'
import { verifyProof } from '../packages/evidence/index.ts'
import { verifyRepair } from '../packages/protocol/compare.ts'
import {
  checkout,
  defaultFlow,
  flowSchema,
  localScenario,
  type Flow,
  type Run,
} from '../packages/protocol/index.ts'

function observe(fixture: string, trial: string, run: Run, expected: string[]) {
  const actual = [...new Set(run.findings.map((f) => f.id))]
  const unexpected = actual.filter((id) => !expected.includes(id))
  const missing = expected.filter((id) => !actual.includes(id))
  const expectedStatus = expected.length ? 'failed' : 'passed'
  return {
    fixture,
    trial,
    revision: run.target?.revision ?? (run.fixed ? 'patched' : 'original'),
    profile: run.scenario.profile,
    seed: run.scenario.seed,
    network: run.scenario.network,
    expected,
    actual,
    unexpected,
    missing,
    expectedStatus,
    status: run.status,
    matched: run.status === expectedStatus && !unexpected.length && !missing.length,
    elapsedMs: run.duration,
    browser: run.browser,
    assertions: run.events.flatMap((e) =>
      e.assertion ? [{ id: e.assertion, outcome: e.outcome }] : [],
    ),
    requests: run.events.filter((e) => e.kind === 'network').length,
    screenshots: run.events.filter((e) => e.shot).length,
  }
}

async function measure(client: LabClient) {
  const before = performance.now()
  const cpu = process.cpuUsage()
  const cases: ReturnType<typeof observe>[] = []
  const checks: { fixture: string; control: string; expected: boolean; actual: boolean }[] = []
  function check(fixture: string, control: string, actual: boolean, expected = true) {
    checks.push({ fixture, control, expected, actual })
  }

  for (const name of ['tasks', 'guide'] as const) {
    const example = await readFile(
      new URL('../examples/flows/' + name + '.json', import.meta.url),
      'utf8',
    )
    const flow = flowSchema.parse(JSON.parse(example))
    if (name === 'tasks') assert.deepEqual(flow, defaultFlow)
    const { id: projectId } = await client.create(name)
    const failure = name === 'tasks' ? 'local.v2.saved' : 'local.v2.title'
    let port = 0
    type Revision = NonNullable<Parameters<typeof startFixture>[2]>
    async function withApp<T>(
      revision: Revision,
      test: (run: (program: Flow, replay?: string) => Promise<Run>, token: string) => Promise<T>,
    ) {
      const { token } = await client.challenge(projectId)
      const app = await startFixture(name, token, revision, port)
      try {
        port = app.port
        const target = { port, revision, screenshots: true }
        const project = await client.connect(projectId, target)
        assert.deepEqual(project.target, target)
        assert((await client.health(projectId)).ok)
        async function run(program: Flow, replay?: string) {
          if (!replay) assert.deepEqual((await client.save(projectId, program)).flow, program)
          return client.run({
            projectId,
            engine: 'local',
            scenario: localScenario(program),
            flow: program,
            expectedTarget: target,
            replay,
          })
        }
        return await test(run, token)
      } finally {
        await app.close()
      }
    }
    const { baseline, replay } = await withApp('original', async (run, token) => {
      const baseline = await run(flow)
      cases.push(observe(name, 'baseline', baseline, [failure]))
      const data = await client.proof(baseline.id)
      const { manifest } = verifyProof(data)
      assert.deepEqual(manifest.run.flow, flow)
      check(name, 'proof includes screenshot evidence', manifest.images.length > 0)
      check(name, 'proof excludes literal ownership marker', data.includes(token), false)
      const replay = await run(flow, manifest.run.id)
      cases.push(observe(name, 'reproduction', replay, [failure]))
      check(name, 'separate execution', baseline.id !== replay.id)
      return { baseline, replay }
    })

    await withApp('patched', async (run) => {
      const patch = await run(flow)
      cases.push(observe(name, 'patch', patch, []))
      check(name, 'verified repair', verifyRepair(baseline, patch))
      check(name, 'verified after replay', verifyRepair(replay, patch))
      check(name, 'gate requires original assertion', gate(patch, undefined, [failure]).passed)
      // Challenge the verifier with altered copies. These are not browser trials.
      check(
        name,
        'removed check',
        verifyRepair(baseline, {
          ...patch,
          events: patch.events.filter((e) => e.assertion !== failure),
        }),
        false,
      )
      check(
        name,
        'unchanged revision',
        verifyRepair(baseline, { ...patch, target: baseline.target }),
        false,
      )
      check(
        name,
        'changed seed',
        verifyRepair(baseline, { ...patch, scenario: { ...patch.scenario, seed: flow.seed + 1 } }),
        false,
      )
      // Also run a real but weaker program that succeeds without checking the defect.
      const shorter = flowSchema.parse({
        ...flow,
        nodes: [
          flow.nodes[0],
          { id: 'landing', op: 'visible', testId: name === 'tasks' ? 'task' : 'blues' },
        ],
      })
      const unrelated = await run(shorter)
      cases.push(observe(name, 'omitted assertion', unrelated, []))
      check(name, 'weaker passing scenario', verifyRepair(baseline, unrelated), false)
      check(
        name,
        'gate rejects omitted assertion',
        gate(unrelated, undefined, [failure]).passed,
        false,
      )
    })
    const adverse = name === 'tasks' ? 'accessibility' : 'overflow'
    await withApp(adverse, async (run) => {
      const observed = await run(flow)
      cases.push(
        observe(name, adverse, observed, [
          adverse === 'accessibility' ? 'axe-image-alt' : 'overflow',
        ]),
      )
      check(name, 'new regression', verifyRepair(baseline, observed), false)
    })
  }

  // Only the built-in Orbit Store permits fault injection.
  const { id: projectId } = await client.create('Orbit controls')
  const contract = await client.run({ projectId, engine: 'journey', scenario: checkout })
  cases.push(observe('orbit', 'contract', contract, ['checkout-contract']))
  await client.patch(projectId, true)
  const interrupted = await client.run({
    projectId,
    engine: 'journey',
    scenario: { ...checkout, network: 'Offline on submit' },
  })
  cases.push(observe('orbit', 'offline', interrupted, ['network-offline']))
  const online = await client.run({ projectId, engine: 'journey', scenario: checkout })
  cases.push(observe('orbit', 'online retry', online, []))
  check('orbit', 'verified contract repair', verifyRepair(contract, online))
  check('orbit', 'changed network', verifyRepair(interrupted, online), false)

  const matched = cases.filter((c) => c.matched).length
  const correct = checks.filter((c) => c.actual === c.expected).length
  const reproductions = cases.filter((c) => c.trial === 'reproduction')
  const report = {
    version: 2,
    suite: 'ProofBench local',
    passed: matched === cases.length && correct === checks.length,
    environment: {
      ...online.environment,
      cpuModel: cpus()[0]?.model,
      availableParallelism: availableParallelism(),
    },
    trials: cases.length,
    matched,
    exactMatchFraction: matched / cases.length,
    falsePositives: cases.reduce((n, c) => n + c.unexpected.length, 0),
    falseNegatives: cases.reduce((n, c) => n + c.missing.length, 0),
    reproduction: {
      attempted: reproductions.length,
      matched: reproductions.filter(
        (c) =>
          c.matched &&
          cases.some((b) => b.fixture === c.fixture && b.trial === 'baseline' && b.matched),
      ).length,
    },
    controls: { tested: checks.length, correct },
    nodeProcess: {
      cpuMicroseconds: process.cpuUsage(cpu),
      peakRssKiB: process.resourceUsage().maxRSS,
    },
    wallMs: Math.round(performance.now() - before),
    cases,
    checks,
  }
  console.log(JSON.stringify(report, null, 2))
  if (!report.passed) process.exitCode = 1
}

const dir = await mkdtemp(join(tmpdir(), 'ensay-local-bench-'))
try {
  const server = await start(0, dir)
  try {
    await measure(new LabClient(new URL(server.url).port))
  } finally {
    await server.close()
  }
} finally {
  await rm(dir, { recursive: true, force: true })
}
