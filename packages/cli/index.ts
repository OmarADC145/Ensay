import { revisions, securityScenario } from '../protocol/security.ts'
import { constants } from 'node:fs'
import { open, writeFile } from 'node:fs/promises'
import { isDeepStrictEqual, parseArgs } from 'node:util'
import { z } from 'zod'
import { compareRuns, sameFlow } from '../protocol/compare.ts'
import { evaluatePolicy, policySchema } from '../protocol/policy.ts'
import {
  checkout,
  flowSchema,
  localScenario,
  outsideScope,
  scenarioSchema,
  targetSchema,
  type Run,
  type RunInput,
} from '../protocol/index.ts'
import { agentSummary, maxProofBytes, proofSchema, verifyProof } from '../evidence/index.ts'
import { gate, LabClient } from './client.ts'

const usage = `ENSAY • local lab CLI
npm run cli -- <command>

  security REVISION --project ID     Run healthy, defective or corrected disposable controls
  projects                           List local project IDs
  create NAME                        Create a local demo project
  challenge ID                       Generate a private ownership marker
  connect ID --port N --revision R   Connect your local app. --screenshots opts in
  health ID                          Recheck the local ownership marker
  save ID FLOW.json                  Replace the saved local program
  validate FILE.json [--scope S]     Check an Orbit scenario or local flow offline
  validate-policy FILE.json          Check a release policy offline
  list [--project ID]                List run summaries
  inspect RUN_ID                     Inspect one terminal run
  compare A B [--gate]               Compare retained runs and verify a repair
  gate RUN_ID [--require ID]         Require a passed run and selected assertions
  gate RUN_ID --policy FILE.json     Evaluate a release policy (0 allow, 2 block, 3 inconclusive)
  run [--scenario PATH] [--load]     Wait for a new simulation
  replay RUN_ID                      Repeat with original saved settings
  reproduce FILE.proof               Repeat checked scenario in a matching project
  cancel                             Stop the active simulation
  fix | revert                       Set demo revision
  export RUN_ID FILE.proof           Save a verified capsule
  verify FILE.proof                  Offline checks without executing a run
  schema                             Print the capsule JSON Schema
  handoff FILE.proof                 Offline structured summary for an agent

Options
  --project ID      Project for run, reproduce, fix and revert
  --scope S         Local scope for connect or validate (inspect, interact, disposable)
  --baseline ID     Original failed run for a policy requiring repair
  --gate            Exit 2 if run, replay or reproduce fails release rules
  --require ID      Require a named assertion to pass. May be repeated.
  --p95-ms NUMBER   Add latency budget to --gate

Use ENSAY_PORT for a different loopback port. Validation, verify, handoff and schema work offline.`

export async function boundedFile(path: string, max: number) {
  const file = await open(path, constants.O_RDONLY | constants.O_NONBLOCK)
  try {
    const stat = await file.stat()
    if (!stat.isFile() || stat.size > max) throw new Error('Expected a bounded regular file')
    const bytes = Buffer.alloc(stat.size)
    await file.read(bytes, 0, stat.size, 0).then(({ bytesRead }) => {
      if (bytesRead !== stat.size) throw new Error('Incomplete input file')
    })
    return bytes
  } finally {
    await file.close()
  }
}

async function readJson(path: string, kind = 'scenario') {
  const bytes = await boundedFile(path, 16 * 1024)
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown
  } catch {
    throw new Error('Invalid ' + kind + ' JSON')
  }
}

const print = (data: unknown) => console.log(JSON.stringify(data, null, 2))
const describe = (r: Run) => ({
  id: r.id,
  projectId: r.projectId,
  scenario: r.scenario.name,
  engine: r.engine,
  securityRevision: r.securityRevision,
  started: r.started,
  fixed: r.engine === 'local' ? undefined : r.fixed,
  revision: r.target?.revision,
  status: r.status,
  duration: r.duration,
  findings: r.findings.length,
})

async function main() {
  const {
    positionals: [command, ...args],
    values: flags,
    tokens,
  } = parseArgs({
    allowPositionals: true,
    tokens: true,
    options: {
      project: { type: 'string' },
      scenario: { type: 'string' },
      load: { type: 'boolean' },
      gate: { type: 'boolean' },
      'p95-ms': { type: 'string' },
      require: { type: 'string', multiple: true },
      policy: { type: 'string' },
      baseline: { type: 'string' },
      scope: { type: 'string' },
      port: { type: 'string' },
      revision: { type: 'string' },
      screenshots: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  })
  if (!command || flags.help || command === 'help') return console.log(usage)
  for (const name of ['scope', 'policy', 'baseline']) {
    if (tokens.filter((t) => t.kind === 'option' && t.name === name).length > 1)
      throw new Error('Supply --' + name + ' only once')
  }
  const gateOptions = ['p95-ms', 'require']
  function expect(count: number, ...allowed: string[]) {
    if (args.length !== count || Object.keys(flags).some((key) => !allowed.includes(key)))
      throw new Error('Unexpected arguments. See npm run cli -- help')
  }

  if (command === 'schema') {
    expect(0)
    return print(proofSchema())
  }
  if (command === 'validate-policy') {
    expect(1)
    const policy = policySchema.parse(await readJson(args[0], 'policy'))
    return print({ valid: true, version: policy.version, engine: policy.engine })
  }
  if (command === 'validate') {
    expect(1, 'scope')
    const value = await readJson(args[0])
    const scenario = z.discriminatedUnion('version', [scenarioSchema, flowSchema]).parse(value)
    if (scenario.version === 1) {
      expect(1)
      return print({ valid: true, version: 1, engine: 'journey', steps: scenario.steps.length })
    }
    const scope = targetSchema.shape.scope.parse(flags.scope)
    const compatibleScopes = targetSchema.shape.scope
      .unwrap()
      .options.filter((mode) => !outsideScope(scenario, { scope: mode }))
    if (!compatibleScopes.length) throw new Error('Flow exceeds all supported scopes')
    if (scope && !compatibleScopes.includes(scope)) throw new Error('Flow exceeds selected scope')
    return print({
      valid: true,
      version: 2,
      engine: 'local',
      steps: scenario.nodes.length,
      scope,
      compatibleScopes,
    })
  }
  if (command === 'verify' || command === 'handoff') {
    expect(1)
    const proof = verifyProof(await boundedFile(args[0], maxProofBytes))
    if (command === 'handoff') return print(agentSummary(proof))
    const { sha256, manifest } = proof
    return print({
      integrity: 'verified',
      provenance: 'unverified',
      version: manifest.version,
      sha256,
      ...describe(manifest.run),
      images: manifest.images.length,
    })
  }
  const gated = flags.gate || command === 'gate'
  const budget = flags['p95-ms'] === undefined ? undefined : Number(flags['p95-ms'])
  if (budget !== undefined && (!gated || !Number.isFinite(budget) || budget <= 0))
    throw new Error('Use --gate and supply a positive --p95-ms budget')
  const required = flags.require ?? []
  if (
    required.length &&
    (!gated || required.length > 32 || required.some((s) => !/^[a-z][a-z0-9._-]{1,95}$/.test(s)))
  )
    throw new Error('Supply up to 32 assertion IDs with a gate')

  const client = new LabClient()
  switch (command) {
    case 'projects':
      expect(0)
      return print((await client.state()).projects)
    case 'create':
      expect(1)
      return print(await client.create(args[0]))
    case 'challenge':
      expect(1)
      return print(await client.challenge(args[0]))
    case 'connect': {
      expect(1, 'port', 'revision', 'screenshots', 'scope')
      if (!flags.port || !/^\d{4,5}$/.test(flags.port) || !flags.revision)
        throw new Error('Specify --port NUMBER and --revision NAME')
      return print(
        await client.connect(args[0], {
          port: Number(flags.port),
          revision: flags.revision,
          screenshots: !!flags.screenshots,
          scope: targetSchema.shape.scope.parse(flags.scope),
        }),
      )
    }
    case 'health':
      expect(1)
      return print(await client.health(args[0]))
    case 'save':
      expect(2)
      return print(await client.save(args[0], flowSchema.parse(await readJson(args[1]))))
    case 'list':
      expect(0, 'project')
      return print(
        (await client.state()).runs
          .filter((r) => flags.project === undefined || r.projectId === flags.project)
          .map(describe),
      )
    case 'inspect':
      expect(1)
      return print(await client.inspect(args[0]))
    case 'gate': {
      if (flags.policy !== undefined) {
        expect(1, 'policy', 'baseline')
        const policy = policySchema.parse(await readJson(flags.policy, 'policy'))
        if (flags.baseline !== undefined && !policy.requireRepair)
          throw new Error('Use --baseline only with requireRepair')
        // Compare the exact trace whose PNG bytes passed the capsule reader.
        const read = (id: string) => (policy.visual ? client.proofRun(id) : client.inspect(id))
        const run = await read(args[0])
        const original = flags.baseline === undefined ? undefined : await read(flags.baseline)
        const report = evaluatePolicy(run, policy, original)
        if (report.decision !== 'allowed') process.exitCode = report.decision === 'blocked' ? 2 : 3
        return print(report)
      }
      expect(1, ...gateOptions)
      const verdict = gate(await client.inspect(args[0]), budget, required)
      if (!verdict.passed) process.exitCode = 2
      return print(verdict)
    }
    case 'compare': {
      expect(2, 'gate')
      const [a, b] = await Promise.all([client.inspect(args[0]), client.inspect(args[1])])
      const comparison = compareRuns(a, b)
      if (gated && !comparison.repairVerified) process.exitCode = 2
      return print(comparison)
    }
    case 'cancel':
      expect(0)
      await client.cancel()
      return print({ requested: 'cancel' })
    case 'export': {
      expect(2)
      if (!args[1].endsWith('.proof')) throw new Error('Choose a .proof output filename')
      const bytes = await client.proof(args[0])
      await writeFile(args[1], bytes, { flag: 'wx', mode: 0o600 })
      return print({ path: args[1], bytes: bytes.length })
    }
    case 'fix':
    case 'revert':
      expect(0, 'project')
      break
    case 'security':
      expect(1, 'project', 'gate', ...gateOptions)
      if (!flags.project) throw new Error('Select a demo project explicitly with --project ID')
      break
    case 'run':
      expect(0, 'project', 'load', 'scenario', 'gate', ...gateOptions)
      break
    case 'reproduce':
      expect(1, 'project', 'gate', ...gateOptions)
      break
    case 'replay':
      expect(1, 'gate', ...gateOptions)
      break
    default:
      throw new Error('Unknown command. See npm run cli -- help')
  }

  const state = await client.state()
  const expected =
    command === 'reproduce'
      ? verifyProof(await boundedFile(args[0], maxProofBytes)).manifest.run
      : command === 'replay'
        ? state.runs.find((r) => r.id === args[0])
        : undefined
  if (command === 'replay' && !expected) throw new Error('Run not retained')
  const selected = command === 'replay' ? expected?.projectId : flags.project
  const project =
    selected === undefined ? state.projects[0] : state.projects.find((p) => p.id === selected)
  if (!project) throw new Error('Unknown project. Check npm run cli -- projects')
  if (command === 'fix' || command === 'revert') {
    if (project.target) throw new Error('Only the demo supports built-in revision changes')
    if (flags.project === undefined && state.projects.length > 1)
      throw new Error('Specify --project ID when changing a revision with multiple projects')
    return print(await client.patch(project.id, command === 'fix'))
  }

  let input: RunInput
  if (command === 'security' || expected?.engine === 'security') {
    if (project.target) throw new Error('Security controls require a demo project')
    const securityRevision = expected?.securityRevision ?? z.enum(revisions).parse(args[0])
    input = {
      projectId: project.id,
      engine: 'security',
      securityRevision,
      scenario: securityScenario,
      replay: command === 'replay' ? expected?.id : undefined,
    }
  } else if (project.target) {
    if (!selected || flags.load || (expected && expected.engine !== 'local'))
      throw new Error(
        'Select a connected local project explicitly with --project ID. Load tests are demo only.',
      )
    if (command === 'reproduce' && (!expected || !sameFlow(project.flow, expected.flow)))
      throw new Error(
        'Review and save the exact local scenario on the selected project before reproduction',
      )
    if (expected && !isDeepStrictEqual(project.target, expected.target))
      throw new Error(
        'The local port, revision, scope and capture consent must match the recorded target',
      )
    // Never use imported target authority or imported actions. Reproduction
    // runs the matching saved program with the selected project's consent.
    const flow = flowSchema.parse(
      flags.scenario !== undefined
        ? await readJson(flags.scenario)
        : command === 'replay'
          ? expected?.flow
          : project.flow,
    )
    input = {
      projectId: project.id,
      engine: 'local',
      expectedTarget: project.target,
      flow,
      scenario: localScenario(flow),
      replay: command === 'replay' ? expected?.id : undefined,
    }
  } else if (expected) {
    if (expected.engine === 'local')
      throw new Error('Local capsules require a matching connected project')
    if (command === 'reproduce' && expected.fixed !== project.fixed)
      throw new Error(
        'Select a matching demo revision with ' + (expected.fixed ? 'fix' : 'revert') + ' first',
      )
    input = {
      projectId: project.id,
      engine: expected.engine,
      scenario: expected.scenario,
      replay: command === 'replay' ? expected.id : undefined,
    }
  } else {
    if (flags.load && flags.scenario !== undefined)
      throw new Error('A load run cannot execute browser steps')
    input = {
      projectId: project.id,
      engine: flags.load ? 'load' : 'journey',
      scenario:
        flags.scenario === undefined
          ? checkout
          : scenarioSchema.parse(await readJson(flags.scenario)),
    }
  }
  const run = await client.run(input)
  if (expected && run.fixed !== expected.fixed) throw new Error('Revision changed before execution')
  const verdict = gated ? gate(run, budget, required) : undefined
  print({
    ...describe(run),
    evidence: run.findings,
    gate: verdict,
    originalStatus: expected?.status,
    originalId: expected?.id,
  })
  if (verdict && !verdict.passed) process.exitCode = 2
}
if (import.meta.main)
  main().catch((err: unknown) => {
    const issue = err instanceof z.ZodError ? err.issues[0] : undefined
    const detail = issue
      ? 'Invalid input at ' + (issue.path.join('.') || 'root') + ' (' + issue.code + ')'
      : err instanceof Error
        ? err.message
        : 'Invalid argument'
    console.error(JSON.stringify({ error: detail }))
    process.exitCode = 1
  })
