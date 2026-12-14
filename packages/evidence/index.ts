import { createHash } from 'node:crypto'
import { z } from 'zod'
import { scenarioSchema, steps, type Run } from '../protocol/index.ts'

export const maxProofBytes = 24 * 1024 * 1024
const maxImageBytes = 1024 * 1024
const checksum = z.string().regex(/^[a-f0-9]{64}$/)
const millis = z.number().nonnegative()
const narrative = z.string().max(4096)
const metadata = z.strictObject({
  format: z.literal('ensay.proof'),
  version: z.literal(1),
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
      engine: z.enum(['journey', 'load']),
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
    .refine((run) => run.findings.every((f) => f.event < run.events.length)),
  images: z
    .array(
      z.strictObject({
        sha256: checksum,
        png: z.string().max(4 * Math.ceil(maxImageBytes / 3)),
      }),
    )
    .max(16),
})
export const completedRunSchema = metadata.shape.run
const envelope = z.strictObject({ manifest: metadata, sha256: checksum })
export const proofSchema = () => z.toJSONSchema(envelope)
export type Proof = z.infer<typeof envelope>
type Manifest = Proof['manifest']

const hash = (data: string | Buffer) => createHash('sha256').update(data).digest('hex')

export function redact(value: string) {
  return value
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
  return {
    ...run,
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
  const commit = process.env.ENSAY_COMMIT
  const result = metadata.safeParse({
    format: 'ensay.proof',
    version: 1,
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
  const ids = shotIds(manifest.run)
  if (ids.size > 16) throw new Error('Too many screenshots')
  for (const id of ids) {
    const bytes = getShot(id)
    checkShot(bytes, id)
    manifest.images.push({ sha256: id, png: bytes.toString('base64') })
  }
  const json = JSON.stringify(manifest)
  const data = Buffer.from(JSON.stringify({ manifest, sha256: hash(json) }))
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
