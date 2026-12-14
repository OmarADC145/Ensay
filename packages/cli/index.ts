import { constants } from 'node:fs'
import { open, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { z } from 'zod'
import { checkout, scenarioSchema, type Run, type RunInput } from '../protocol/index.ts'
import { maxProofBytes, proofSchema, verifyProof } from '../evidence/index.ts'
import { gate, LabClient } from './client.ts'

const usage = `ENSAY • local lab CLI
npm run cli -- <command>

  projects                           List local project IDs
  create NAME                        Create a local demo project
  list                               List runs across projects
  run [--scenario PATH] [--load]     Wait for a new simulation
  replay RUN_ID                      Repeat with original saved settings
  reproduce FILE.proof               Repeat checked scenario in a matching demo
  cancel                             Stop the active simulation
  fix | revert                       Set demo revision
  export RUN_ID FILE.proof           Save a verified capsule
  verify FILE.proof                  Offline checks without executing a run
  schema                             Print the v1 capsule JSON Schema

Options
  --project ID      Project for run, reproduce, fix and revert
  --gate            Exit 2 if run, replay or reproduce fails release rules
  --p95-ms NUMBER   Add latency budget to --gate

Use ENSAY_PORT for a different loopback port. Run npm start first except for verify and schema.`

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

async function readScenario(path: string) {
  const bytes = await boundedFile(path, 16 * 1024)
  try {
    return scenarioSchema.parse(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)))
  } catch {
    throw new Error('Invalid v1 scenario JSON')
  }
}

const print = (data: unknown) => console.log(JSON.stringify(data, null, 2))
const describe = (r: Run) => ({
  id: r.id,
  projectId: r.projectId,
  scenario: r.scenario.name,
  engine: r.engine,
  started: r.started,
  fixed: r.fixed,
  status: r.status,
  duration: r.duration,
  findings: r.findings.length,
})

async function main() {
  const {
    positionals: [command, ...args],
    values: flags,
  } = parseArgs({
    allowPositionals: true,
    options: {
      project: { type: 'string' },
      scenario: { type: 'string' },
      load: { type: 'boolean' },
      gate: { type: 'boolean' },
      'p95-ms': { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  })
  if (!command || flags.help || command === 'help') return console.log(usage)

  function expect(count: number, ...allowed: string[]) {
    if (args.length !== count || Object.keys(flags).some((key) => !allowed.includes(key)))
      throw new Error('Unexpected arguments. See npm run cli -- help')
  }

  if (command === 'schema') {
    expect(0)
    return print(proofSchema())
  }
  if (command === 'verify') {
    expect(1)
    const { sha256, manifest } = verifyProof(await boundedFile(args[0], maxProofBytes))
    return print({
      integrity: 'verified',
      sha256,
      ...describe(manifest.run),
      images: manifest.images.length,
    })
  }

  const client = new LabClient()
  switch (command) {
    case 'projects':
      expect(0)
      return print((await client.state()).projects)
    case 'create':
      expect(1)
      return print(await client.create(args[0]))
    case 'list':
      expect(0)
      return print((await client.state()).runs.map(describe))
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
    case 'run':
      expect(0, 'project', 'load', 'scenario', 'gate', 'p95-ms')
      break
    case 'reproduce':
      expect(1, 'project', 'gate', 'p95-ms')
      break
    case 'replay':
      expect(1, 'gate', 'p95-ms')
      break
    default:
      throw new Error('Unknown command. See npm run cli -- help')
  }

  const budget = flags['p95-ms'] === undefined ? undefined : Number(flags['p95-ms'])
  if (budget !== undefined && (!flags.gate || !Number.isFinite(budget) || budget <= 0))
    throw new Error('Use --gate and supply a positive --p95-ms budget')
  const state = await client.state()
  const project =
    flags.project === undefined
      ? state.projects[0]
      : state.projects.find((p) => p.id === flags.project)
  if (!project) throw new Error('Unknown project. Check npm run cli -- projects')
  if (command === 'fix' || command === 'revert') {
    if (flags.project === undefined && state.projects.length > 1)
      throw new Error('Specify --project ID when changing a revision with multiple projects')
    return print(await client.patch(project.id, command === 'fix'))
  }

  let input: RunInput
  let expected: Run | undefined
  if (command === 'replay') {
    expected = state.runs.find((r) => r.id === args[0])
    if (!expected) throw new Error('Run not retained')
    input = {
      projectId: expected.projectId,
      engine: expected.engine,
      scenario: expected.scenario,
      replay: expected.id,
    }
  } else if (command === 'reproduce') {
    const { manifest } = verifyProof(await boundedFile(args[0], maxProofBytes))
    expected = manifest.run
    if (expected.fixed !== project.fixed)
      throw new Error(
        'Select a matching demo revision with ' + (expected.fixed ? 'fix' : 'revert') + ' first',
      )
    input = { projectId: project.id, engine: expected.engine, scenario: expected.scenario }
  } else {
    input = {
      projectId: project.id,
      engine: flags.load ? 'load' : 'journey',
      scenario: flags.scenario === undefined ? checkout : await readScenario(flags.scenario),
    }
  }
  const run = await client.run(input)
  if (expected && run.fixed !== expected.fixed)
    throw new Error('Demo revision changed before execution')
  const verdict = flags.gate ? gate(run, budget) : undefined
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
    const detail =
      err instanceof Error && !(err instanceof z.ZodError) ? err.message : 'Invalid argument'
    console.error(JSON.stringify({ error: detail }))
    process.exitCode = 1
  })
