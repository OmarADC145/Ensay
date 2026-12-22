import { securityTrace, revisions, rules } from '../protocol/security.ts'
import { localChecksComplete } from '../protocol/compare.ts'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import type { IncomingMessage } from 'node:http'
import { z } from 'zod'
import {
  scenarioSchema,
  steps,
  environmentSchema,
  flowSchema,
  idSchema,
  targetSchema,
  localScenario,
  outsideScope,
  type Run,
} from '../protocol/index.ts'

export const maxProofBytes = 24 * 1024 * 1024
const maxImageBytes = 1024 * 1024
const checksum = z.string().regex(/^[a-f0-9]{64}$/)
const millis = z.number().nonnegative()
const narrative = z.string().max(4096)
const runtime = z.string().regex(/^[a-z0-9_.+-]{1,40}$/i)
const dependency = z
  .string()
  .regex(/^\d+\.\d+\.\d+([+-][a-z0-9.-]+)?$/i)
  .max(64)
const dependencies = z.strictObject({
  playwright: dependency,
  axeCore: dependency,
  zod: dependency,
})
const require = createRequire(import.meta.url)
const installed = dependencies.parse({
  playwright: require('playwright/package.json').version,
  axeCore: require('axe-core/package.json').version,
  zod: require('zod/package.json').version,
})
const environment = environmentSchema.extend({
  platform: runtime,
  arch: runtime,
  node: z
    .string()
    .regex(/^v?\d+\.\d+\.\d+([+-][a-z0-9.-]+)?$/i)
    .max(30),
})

function validTrace(run: Run) {
  if (run.engine === 'security') return securityTrace(run)
  if (run.securityRevision) return false
  if (run.findings.some((f) => f.event >= run.events.length)) return false
  if (!run.environment) {
    // The legacy format never had target authority or structured assertions.
    return (
      run.engine !== 'local' &&
      !run.flow &&
      !run.target &&
      !run.events.some((e) => e.node || e.assertion || e.httpStatus || e.point)
    )
  }
  const local = run.engine === 'local'
  if (local) {
    if (
      !run.flow ||
      !run.target ||
      outsideScope(run.flow, run.target) ||
      (run.environment.runner === '2.1' &&
        run.status === 'passed' &&
        (!localChecksComplete(run) || run.findings.length > 0)) ||
      run.fixed ||
      JSON.stringify(run.scenario) !== JSON.stringify(localScenario(run.flow))
    )
      return false
  } else if (run.flow || run.target) return false
  const known = new Set(run.flow?.nodes.map((n) => n.id))
  return run.events.every((e, i) => {
    if (e.ms > run.duration || (i > 0 && e.ms < run.events[i - 1].ms)) return false
    if ((e.resource || e.endpoint || e.method) && (!local || e.kind !== 'network')) return false
    if (
      e.endpoint &&
      !run.flow?.nodes.some(
        (n) => n.op === 'response' && n.id === e.endpoint && e.method === n.method,
      )
    )
      return false
    if (e.decision) {
      const node = run.flow?.nodes.find((n) => n.id === e.node)
      if (!local || e.kind !== 'check' || !node) return false
      if (['skip', 'take'].includes(e.decision) ? node.op !== 'ifVisible' : node.op !== 'choose')
        return false
    }
    if (e.method && e.method !== 'GET' && run.target?.scope !== 'disposable') return false
    if (
      e.kind === 'network' &&
      local &&
      run.environment?.runner === '2.1' &&
      e.httpStatus !== undefined &&
      (!e.resource ||
        !e.method ||
        e.outcome !== (e.httpStatus >= 200 && e.httpStatus < 300 ? 'ok' : 'error'))
    )
      return false
    if (
      e.sourceEvent !== undefined &&
      (e.kind !== 'check' ||
        !local ||
        !e.node ||
        !run.flow?.nodes.some((n) => n.id === e.node && n.op === 'response') ||
        e.sourceEvent >= i ||
        run.events[e.sourceEvent].kind !== 'network' ||
        run.events[e.sourceEvent].endpoint !== e.node)
    )
      return false
    if (e.httpStatus !== undefined && e.kind !== 'network') return false
    if (e.assertion && e.kind !== 'check') return false
    if (e.node && !known.has(e.node)) return false
    if (local) {
      if (e.step || (e.shot && !run.target?.screenshots)) return false
      if (e.kind === 'check') {
        if (e.node) return e.assertion === 'local.v2.' + e.node
        return e.assertion === 'local.v2.accessibility'
      }
      if (e.kind === 'action' && !e.node) return false
    } else if (
      e.assertion &&
      (!e.assertion.startsWith('orbit.v1.') || (e.shot && e.assertion !== 'orbit.v1.' + e.step))
    )
      return false
    return true
  })
}

const metadata = z.strictObject({
  format: z.literal('ensay.proof'),
  version: z.union([z.literal(1), z.literal(2)]),
  exporter: z.strictObject({
    node: z.string().max(64),
    platform: z.string().max(64),
    arch: z.string().max(64),
    commit: z
      .string()
      .regex(/^[a-f0-9]{40}$/)
      .nullable(),
  }),
  run: z
    .strictObject({
      version: z.literal(1),
      id: z.uuidv4(),
      projectId: z.uuidv4(),
      engine: z.enum(['journey', 'load', 'local', 'security']),
      securityRevision: z.enum(revisions).optional(),
      environment: environment.optional(),
      target: targetSchema.optional(),
      flow: flowSchema.optional(),
      scenario: scenarioSchema,
      fixed: z.boolean(),
      started: z.int().nonnegative(),
      duration: millis,
      status: z.enum(['passed', 'failed', 'inconclusive', 'cancelled']),
      browser: z.string().max(128),
      events: z
        .array(
          z.strictObject({
            ms: millis,
            kind: z.enum(['action', 'check', 'network', 'console', 'system']),
            message: narrative,
            outcome: z.enum(['ok', 'error', 'info']),
            step: z.enum(steps).optional(),
            duration: millis.optional(),
            shot: checksum.optional(),
            node: idSchema.optional(),
            assertion: z
              .string()
              .max(96)
              .regex(/^[a-z][a-z0-9._-]+$/)
              .optional(),
            httpStatus: z.int().min(100).max(599).optional(),
            resource: z
              .enum(['document', 'script', 'stylesheet', 'image', 'font', 'xhr', 'fetch'])
              .optional(),
            method: z.enum(['GET', 'POST', 'PATCH', 'DELETE']).optional(),
            endpoint: idSchema.optional(),
            decision: z.enum(['primary', 'alternative', 'take', 'skip']).optional(),
            sourceEvent: z.int().min(0).max(511).optional(),
            point: z
              .strictObject({ x: z.number().min(0).max(4096), y: z.number().min(0).max(4096) })
              .optional(),
          }),
        )
        .max(512),
      findings: z
        .array(
          z.strictObject({
            id: z.string().min(1).max(128),
            title: narrative,
            detail: narrative,
            advice: narrative,
            severity: z.enum(['high', 'medium', 'low']),
            engine: z.enum(['Integrity', 'Accessibility', 'Security', 'Network', 'Visual']),
            event: z.int().nonnegative(),
          }),
        )
        .max(256),
      samples: z.array(z.strictObject({ ms: millis, latency: millis, ok: z.boolean() })).max(2048),
    })
    .refine(validTrace),
  images: z
    .array(
      z.strictObject({
        sha256: checksum,
        png: z.string().max(4 * Math.ceil(maxImageBytes / 3)),
      }),
    )
    .max(16),
  context: z
    .strictObject({
      environmentSha256: checksum,
      scenarioSha256: checksum,
      exporterTools: dependencies,
      replay: z.enum([
        'approved-local',
        'orbit-original',
        'orbit-patched',
        'stock',
        'security-healthy',
        'security-defective',
        'security-corrected',
      ]),
    })
    .optional(),
})
export const completedRunSchema = metadata.shape.run
const envelope = z.strictObject({
  manifest: metadata.refine((m) => {
    if (m.version === 1) return !m.run.environment && !m.context
    if (!m.run.environment || !m.context) return false
    const fields = fingerprints(m.run)
    return (
      fields.environmentSha256 === m.context.environmentSha256 &&
      fields.scenarioSha256 === m.context.scenarioSha256 &&
      fields.replay === m.context.replay
    )
  }),
  sha256: checksum,
})
export const proofSchema = () => z.toJSONSchema(envelope)
export type Proof = z.infer<typeof envelope>
type Manifest = Proof['manifest']

const hash = (data: string | Buffer) => createHash('sha256').update(data).digest('hex')

function fingerprints(run: Run) {
  return {
    environmentSha256: hash(JSON.stringify([run.environment, run.browser])),
    scenarioSha256: hash(JSON.stringify([run.engine, run.flow ?? run.scenario])),
    replay: run.securityRevision
      ? (`security-${run.securityRevision}` as const)
      : run.engine === 'local'
        ? ('approved-local' as const)
        : run.engine === 'load'
          ? ('stock' as const)
          : run.fixed
            ? ('orbit-patched' as const)
            : ('orbit-original' as const),
  }
}

export function redact(value: string) {
  return value
    .replace(/[a-f0-9]{64}/gi, '[redacted]')
    .replace(
      /\b(?:set-cookie|cookie|authorization|proxy-authorization)["']?\s*[:=][^\r\n]*/gi,
      '[redacted]',
    )
    .replace(/\b(?:basic|bearer)\s+\S+/gi, '[redacted]')
    .replace(/\b(?:https?:\/\/)[^/\s]+@/gi, '[redacted]@')
    .replace(/\?[^\s]+/g, '?[redacted]')
    .replace(
      /\b(?:[\w-]*token|api[_-]?key|pass(?:word|wd)?|credential|secret|session[_-]?id)["']?\s*[:=].*/gi,
      '[redacted]',
    )
    .replace(
      /\b(?:gh[pousr]_\w+|github_pat_\w+|sk-[\w-]+|eyJ[\w-]+\.[\w-]+\.[\w-]+)/g,
      '[redacted]',
    )
}

function scrub(run: Run): Run {
  // Rewriting action parameters can change what reproduction would test.
  // Refuse suspicious values instead of serializing them or silently changing actions.
  if (run.flow) {
    const structural = [run.target?.revision, ...run.flow.nodes.flatMap((n) => Object.values(n))]
    if (structural.some((value) => typeof value === 'string' && redact(value) !== value))
      throw new Error('Review sensitive flow fields before exporting')
  }
  return {
    ...run,
    ...(run.flow && { flow: { ...run.flow, name: redact(run.flow.name).slice(0, 48).trim() } }),
    browser: redact(run.browser),
    scenario: { ...run.scenario, name: redact(run.scenario.name).slice(0, 48).trim() },
    events: run.events.map((e) => ({ ...e, message: redact(e.message) })),
    findings: run.findings.map((f) => ({
      ...f,
      id: redact(f.id),
      title: redact(f.title),
      detail: redact(f.detail),
      advice: redact(f.advice),
    })),
  }
}

function shotIds(run: Run) {
  return new Set(run.events.flatMap((event) => (event.shot === undefined ? [] : [event.shot])))
}

// The capsule is never extracted. PNGs are opaque bytes with a checked header,
// size and digest. Never feed imported pixels to a decoder here.
function checkShot(bytes: Buffer, id: string) {
  if (
    bytes.length < 33 ||
    bytes.length > maxImageBytes ||
    bytes.subarray(0, 16).toString('hex') !== '89504e470d0a1a0a0000000d49484452' ||
    bytes.readUInt32BE(16) === 0 ||
    bytes.readUInt32BE(20) === 0 ||
    bytes.readUInt32BE(16) > 4096 ||
    bytes.readUInt32BE(20) > 4096 ||
    hash(bytes) !== id
  )
    throw new Error('Invalid screenshot or digest')
}

export function makeProof(run: Run, getShot: (id: string) => Buffer): Buffer {
  // Strictly check every key, reference and identifier before touching storage.
  const commit = run.environment ? run.environment.commit : process.env.ENSAY_COMMIT
  const result = metadata.safeParse({
    format: 'ensay.proof',
    version: run.environment ? 2 : 1,
    exporter: {
      node: process.version,
      platform: process.platform,
      arch: process.arch,
      commit: commit && /^[a-f0-9]{40}$/.test(commit) ? commit : null,
    },
    run: scrub(run),
    images: [],
  })
  if (!result.success) throw new Error('Invalid or unfinished run')
  const manifest = result.data
  if (manifest.version === 2)
    manifest.context = { ...fingerprints(manifest.run), exporterTools: installed }
  const ids = shotIds(manifest.run)
  if (ids.size > 16) throw new Error('Too many screenshots')
  for (const id of ids) {
    const bytes = getShot(id)
    checkShot(bytes, id)
    manifest.images.push({ sha256: id, png: bytes.toString('base64') })
  }
  // Normalize object ordering after adding the context and image bytes.
  const canonical = metadata.parse(manifest)
  const json = JSON.stringify(canonical)
  const data = Buffer.from(JSON.stringify({ manifest: canonical, sha256: hash(json) }))
  if (data.length > maxProofBytes) throw new Error('Proof too large')
  return data
}

// Bound structural work before allocating arbitrary trees or schema errors.
function parseBounded(data: Buffer): unknown {
  if (data.length > maxProofBytes) throw new Error('Proof too large')
  let depth = 0,
    tokens = 0,
    inString = false
  for (let i = 0; i < data.length; i++) {
    const c = data[i]
    if (inString && c === 92) {
      i++
      continue
    }
    if (c === 34) inString = !inString
    if (inString) continue
    if (c === 91 || c === 123) depth++
    if (c === 93 || c === 125) depth--
    if (c === 44 || c === 58) tokens++
    if (depth > 12 || tokens > 48000) throw new Error('Proof exceeds structural limits')
  }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(data))
  } catch {
    throw new Error('Invalid proof JSON')
  }
}

function verifyImages(manifest: Manifest) {
  const expected = shotIds(manifest.run)
  for (const { sha256, png } of manifest.images) {
    if (!expected.delete(sha256)) throw new Error('Unexpected screenshot')
    const bytes = Buffer.from(png, 'base64')
    if (bytes.toString('base64') !== png) throw new Error('Invalid base64')
    checkShot(bytes, sha256)
  }
  if (expected.size) throw new Error('Missing screenshot')
}

export function verifyProof(bytes: Buffer): Proof {
  const parsed = envelope.safeParse(parseBounded(bytes))
  if (!parsed.success) throw new Error('Unsupported or invalid proof schema')
  const proof = parsed.data
  if (!Buffer.from(JSON.stringify(proof)).equals(bytes))
    throw new Error('Non-canonical proof encoding')
  if (hash(JSON.stringify(proof.manifest)) !== proof.sha256)
    throw new Error('Proof checksum mismatch')
  verifyImages(proof.manifest)
  return proof
}

// This projection deliberately excludes imported instructions, selectors, assertion
// literals, names, revision labels, machine-specific locations and all screenshot data.
export function agentSummary({ manifest, sha256 }: Proof) {
  const { run, context } = manifest
  const { profile, accessibility, network, seed, steps } = run.scenario
  const position = new Map(run.flow?.nodes.map((n, i) => [n.id, i]))
  return {
    format: 'ensay.handoff' as const,
    version: 1,
    proofVersion: manifest.version,
    sha256,
    provenance: 'unverified' as const,
    engine: run.engine,
    status: run.status,
    durationMs: run.duration,
    scenario: run.securityRevision
      ? { securityRevision: run.securityRevision, checks: rules.map((r) => r.id) }
      : {
          profile,
          accessibility,
          seed,
          ...(run.flow
            ? {
                patience: run.flow.patience,
                persona: run.flow.persona,
                network: run.flow.network,
                actionBudget: run.flow.actionBudget,
                operations: run.flow.nodes.map((n) => n.op),
              }
            : { steps, network }),
        },
    fixed: run.engine === 'journey' ? run.fixed : undefined,
    environmentSha256: context?.environmentSha256,
    scenarioSha256: context?.scenarioSha256,
    replay: context?.replay,
    findings: run.findings.map(({ severity, engine, event }) => ({ severity, engine, event })),
    ...(run.securityRevision && {
      // Project only the closed, locally defined vocabulary. Never copy imported narrative.
      controls: rules.flatMap((rule, i) => {
        const event = i * 2 + 1
        const check = run.events[event]
        if (check?.assertion !== rule.id) return []
        return [
          {
            event,
            id: rule.id,
            expected: rule.expected,
            observed: check.outcome === 'ok' ? rule.expected : rule.regression,
            remediation: rule.advice,
          },
        ]
      }),
    }),
    events: run.events.map(
      (
        {
          ms,
          kind,
          step,
          node,
          assertion,
          outcome,
          httpStatus,
          message,
          duration,
          resource,
          method,
          decision,
          sourceEvent,
        },
        event,
      ) => ({
        event,
        ms,
        kind,
        step,
        node: node ? position.get(node) : undefined,
        outcome,
        durationMs: duration,
        resource,
        method,
        decision,
        sourceEvent,
        assertionSha256: assertion ? hash(assertion) : undefined,
        httpStatus,
        orderStatus:
          kind === 'network' && run.engine === 'journey'
            ? /^POST \/api\/orders → (201|422)$/.exec(message)?.[1]
            : undefined,
      }),
    ),
    imageCount: manifest.images.length,
    sampleCount: run.samples.length,
    failedSamples: run.samples.filter((s) => !s.ok).length,
  }
}

export type Handoff = ReturnType<typeof agentSummary>
let inspecting = false

// The server enforces Host, Origin and X-Ensay before entering here. Only a
// single upload can reserve memory. No filename, archive or path is accepted.
export async function inspectProof(req: IncomingMessage): Promise<Handoff> {
  const size = Number(req.headers['content-length'])
  if (
    inspecting ||
    req.method !== 'POST' ||
    req.headers['content-type'] !== 'application/octet-stream' ||
    req.headers['content-encoding'] ||
    !Number.isSafeInteger(size) ||
    size < 2 ||
    size > maxProofBytes
  )
    throw Error('Invalid proof upload')
  inspecting = true
  const deadline = setTimeout(() => req.destroy(), 10000)
  try {
    const data = Buffer.alloc(size)
    let offset = 0
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      if (!Buffer.isBuffer(chunk) || offset + chunk.length > size)
        throw Error('Invalid proof length')
      offset += chunk.copy(data, offset)
    }
    if (offset !== size) throw Error('Incomplete proof')
    return agentSummary(verifyProof(data))
  } finally {
    clearTimeout(deadline)
    inspecting = false
  }
}
