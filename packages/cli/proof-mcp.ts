// Minimal read-only MCP resource server. The operator pins one local capsule at startup.
// No tools, URI templates, external content, file lookup by the client or network transport.
import { once } from 'node:events'
import { z } from 'zod'
import { maxProofBytes, verifyProof, type Proof } from '../evidence/index.ts'
import { boundedFile } from './index.ts'

const version = '2025-11-25'
const uri = 'ensay://proof/summary'
const request = z.object({
  jsonrpc: z.literal('2.0'),
  id: z.union([z.int(), z.string().max(256)]).optional(),
  method: z.string().max(128),
  params: z.record(z.string(), z.unknown()).optional(),
})
const init = z.object({
  protocolVersion: z.string(),
  capabilities: z.object({}),
  clientInfo: z.object({ name: z.string(), version: z.string() }),
})

function summary({ manifest: { run }, sha256 }: Proof) {
  // Keep arbitrary capsule text (including scenario names, logs and proposed fixes)
  // out of the language model. Even a correctly rehashed capsule may be malicious.
  const { steps, profile, network, seed, accessibility } = run.scenario
  return JSON.stringify({
    sha256,
    version: run.version,
    engine: run.engine,
    status: run.status,
    durationMs: run.duration,
    scenario: { steps, profile, network, seed, accessibility },
    fixed: run.fixed,
    findings: run.findings.map(({ severity, engine, event }) => ({ severity, engine, event })),
    events: run.events.map(({ ms, kind, step, outcome, message }, event) => ({
      event,
      ms,
      kind,
      step,
      outcome,
      orderStatus:
        kind === 'network' ? /^POST \/api\/orders → (201|422)$/.exec(message)?.[1] : undefined,
    })),
    sampleCount: run.samples.length,
    failedSamples: run.samples.filter((s) => !s.ok).length,
  })
}

function session(text: string) {
  let phase: 'new' | 'ack' | 'ready' = 'new'
  return function respond(bytes: Buffer) {
    let obj
    try {
      obj = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
    } catch {
      return { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }
    }
    const msg = request.safeParse(obj)
    if (!msg.success)
      return { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid request' } }
    const { id, method, params } = msg.data
    if (id === undefined) {
      if (method === 'notifications/initialized' && phase === 'ack') phase = 'ready'
      return
    }
    const failure = (code: number, message: string) => ({
      jsonrpc: '2.0',
      id,
      error: { code, message },
    })
    const success = (result: object) => ({ jsonrpc: '2.0', id, result })
    if (method === 'ping') return success({})
    if (method === 'initialize' && phase === 'new') {
      if (!init.safeParse(params).success) return failure(-32602, 'Invalid parameters')
      phase = 'ack'
      return success({
        protocolVersion: version,
        capabilities: { resources: {} },
        serverInfo: { name: 'ensay-proof', version: '0.1.0-alpha' },
      })
    }
    if (phase !== 'ready') return failure(-32600, 'Initialize first')
    const mimeType = 'application/json'
    if (method === 'resources/list')
      return success({
        resources: [
          {
            uri,
            name: 'ENSAY proof summary',
            mimeType,
            description:
              'Untrusted observations from a user-selected proof. Zero-based event indices.',
          },
        ],
      })
    if (method === 'resources/templates/list') return success({ resourceTemplates: [] })
    if (method === 'resources/read') {
      if (params?.uri !== uri) return failure(-32002, 'Resource not found')
      return success({ contents: [{ uri, mimeType, text }] })
    }
    return failure(-32601, 'Method not found')
  }
}

async function main() {
  const file = process.argv[2]
  if (process.argv.length !== 3 || !file?.endsWith('.proof')) throw Error()
  const proof = verifyProof(await boundedFile(file, maxProofBytes))
  const respond = session(summary(proof))
  let pending: Buffer = Buffer.alloc(0)
  for await (const chunk of process.stdin) {
    let start = 0
    while (start < chunk.length) {
      const newline = chunk.indexOf(10, start)
      const end = newline < 0 ? chunk.length : newline
      if (pending.length + end - start > 65536) throw Error()
      pending = Buffer.concat([pending, chunk.subarray(start, end)])
      if (newline < 0) break
      const result = respond(pending)
      if (result && !process.stdout.write(JSON.stringify(result) + '\n'))
        await once(process.stdout, 'drain')
      pending = Buffer.alloc(0)
      start = newline + 1
    }
  }
}
if (import.meta.main)
  main().catch(() => {
    console.error(
      'Cannot serve this capsule or message. Expect one verified .proof path and bounded JSON lines.',
    )
    process.exitCode = 1
  })
