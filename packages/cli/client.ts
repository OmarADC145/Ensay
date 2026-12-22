import { securityTrace } from '../protocol/security.ts'
import { setTimeout as pause } from 'node:timers/promises'
import { z } from 'zod'
import {
  type State,
  type Run,
  type RunInput,
  type Project,
  targetSchema,
  flowSchema,
  type Target,
  type Flow,
} from '../protocol/index.ts'
import { completedRunSchema, maxProofBytes, verifyProof } from '../evidence/index.ts'

import { localChecksComplete } from '../protocol/compare.ts'
import { sampleP95 } from '../protocol/policy.ts'

const uuid = z.uuidv4()

export class LabClient {
  readonly url: string
  constructor(port: string | number = process.env.ENSAY_PORT ?? process.env.PORT ?? '3000') {
    if (!/^[1-9]\d{0,4}$/.test(String(port)) || Number(port) > 65535)
      throw new Error('ENSAY_PORT must be an integer from 1 to 65535')
    this.url = 'http://127.0.0.1:' + port
  }

  private async request(path: string, method = 'GET', body?: unknown) {
    let res: Response
    try {
      res = await fetch(this.url + '/api/' + path, {
        method,
        redirect: 'error',
        headers: {
          'X-Ensay': '1',
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(12000),
      })
    } catch {
      throw new Error('Cannot reach ENSAY at ' + this.url + '. Check npm start and ENSAY_PORT.')
    }
    if (!res.ok) {
      const err = await res.json().catch(() => null)
      const detail =
        typeof err?.error === 'string' ? JSON.stringify(err.error.slice(0, 180)) : res.status
      throw new Error('Local API rejected the request (' + detail + ')')
    }
    return res
  }

  async state(): Promise<State> {
    return (await this.request('state')).json()
  }
  async create(name: string): Promise<Project> {
    return (await this.request('projects', 'POST', { name })).json()
  }
  async patch(id: string, fixed: boolean): Promise<Project> {
    return (await this.request('projects/' + uuid.parse(id), 'PATCH', { fixed })).json()
  }
  async challenge(id: string): Promise<{ token: string }> {
    const r = await this.request('projects/' + uuid.parse(id) + '/challenge', 'POST', {})
    return z.object({ token: z.string().regex(/^[0-9a-f]{64}$/) }).parse(await r.json())
  }
  async connect(id: string, target: Target): Promise<Project> {
    return (
      await this.request(
        'projects/' + uuid.parse(id) + '/connect',
        'POST',
        targetSchema.parse(target),
      )
    ).json()
  }
  async health(id: string): Promise<{ ok: true }> {
    return (await this.request('projects/' + uuid.parse(id) + '/health', 'POST', {})).json()
  }
  async save(id: string, flow: Flow): Promise<Project> {
    return (
      await this.request('projects/' + uuid.parse(id), 'PATCH', { flow: flowSchema.parse(flow) })
    ).json()
  }
  async inspect(id: string): Promise<Run> {
    const run = await (await this.request('runs/' + uuid.parse(id))).json()
    if (run.id !== id) throw new Error('Received a different run')
    if (run.status === 'running')
      throw new Error('Wait for this run to finish before inspecting it')
    return completedRunSchema.parse(run)
  }
  async cancel() {
    await this.request('cancel', 'POST', {})
  }

  async run(input: RunInput): Promise<Run> {
    let run: Run = await (await this.request('runs', 'POST', input)).json()
    const id = uuid.parse(run.id)
    const deadline = performance.now() + 90000
    while (run.status === 'running') {
      if (performance.now() > deadline)
        throw new Error('Wait limit exceeded. Inspect the active run or use cancel.')
      await pause(350)
      run = await (await this.request('runs/' + id)).json()
      if (run.id !== id) throw new Error('Received a different run')
    }
    const result = completedRunSchema.safeParse(run)
    if (!result.success) throw new Error('Invalid run response from local API')
    return result.data
  }
  async proof(id: string) {
    return (await this.readProof(id)).data
  }
  async proofRun(id: string) {
    return (await this.readProof(id)).run
  }
  private async readProof(id: string) {
    const res = await this.request('runs/' + uuid.parse(id) + '/proof')
    const chunks: Uint8Array[] = []
    let length = 0
    if (!res.body) throw new Error('No capsule received')
    for await (const chunk of res.body) {
      length += chunk.byteLength
      if (length > maxProofBytes) throw new Error('Proof too large')
      chunks.push(chunk)
    }
    const data = Buffer.concat(chunks)
    const { run } = verifyProof(data).manifest
    if (run.id !== id) throw new Error('Proof belongs to a different run')
    return { data, run }
  }
}

export function gate(run: Run, budget?: number, required: readonly string[] = []) {
  const p95 = sampleP95(run)
  const violations = []
  if (run.engine === 'security' && !securityTrace(run))
    violations.push('Incomplete business logic trace')
  if (run.status !== 'passed') violations.push('Run did not pass')
  if (run.engine === 'local' && !localChecksComplete(run))
    violations.push('Incomplete local assertion path')
  if (run.events.some((e) => e.kind === 'check' && e.outcome === 'error'))
    violations.push('Failed check')
  for (const id of required) {
    const matched = run.events.filter((e) => e.kind === 'check' && e.assertion === id)
    if (!matched.length || matched.some((e) => e.outcome !== 'ok'))
      violations.push('Missing or unpassed assertion: ' + id)
  }
  if (run.findings.some((f) => f.severity === 'high')) violations.push('High severity finding')
  if (run.samples.some((s) => !s.ok)) violations.push('Unsuccessful sample')
  if (
    budget !== undefined &&
    (!Number.isFinite(budget) || budget <= 0 || p95 === null || p95 > budget)
  )
    violations.push('p95 budget unverified or exceeded')
  return { passed: violations.length === 0, violations, p95ms: p95 }
}
