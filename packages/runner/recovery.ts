import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { createServer, get } from 'node:http'
import { availableParallelism } from 'node:os'
import { z } from 'zod'

const settings = z.strictObject({
  requests: z.int().min(6).max(96),
  concurrency: z.int().min(1).max(4),
})
const host = '127.0.0.1'
const path = '/api/stock'
const deadlineMs = 8000
const requestMs = 1500
const MiB = 1024 ** 2
const round = (n: number) => Math.round(n * 10) / 10
const delays = { baseline: 12, outage: 48, recovery: 12 }
type Phase = keyof typeof delays
type Policy = 'missing' | 'nosniff' | 'other'
type Observation = { status: number; json: boolean; body: string; policy: Policy }
let busy = false

// Keep the only destination inside this closure. No client-controlled phase, port or URL.
function mock() {
  let phase: Phase = 'baseline'
  const id = randomUUID()
  let port = 0
  let maxTimerLagMs = 0
  const http = createServer(
    { headersTimeout: requestMs, requestTimeout: requestMs },
    (req, res) => {
      if (
        req.method !== 'GET' ||
        req.url !== path ||
        req.headers.host !== host + ':' + port ||
        req.headers['x-ensay-job'] !== id
      ) {
        res.writeHead(403).end()
        return
      }
      const current = phase
      const delay = delays[current]
      const started = performance.now()
      const timer = setTimeout(() => {
        maxTimerLagMs = Math.max(maxTimerLagMs, performance.now() - started - delay)
        res.setHeader('Content-Type', 'application/json')
        if (current === 'recovery') res.setHeader('X-Content-Type-Options', 'nosniff')
        if (current === 'outage') res.writeHead(503).end('{"error":"unavailable"}')
        else res.end('{"available":true}')
      }, delay)
      res.once('close', () => clearTimeout(timer))
    },
  )
  http.maxConnections = 8
  return {
    async open() {
      http.listen(0, host)
      await once(http, 'listening')
      const address = http.address()
      if (!address || typeof address === 'string') throw new Error('Fixture unavailable')
      port = address.port
    },
    begin(name: Phase) {
      phase = name
    },
    lag: () => round(maxTimerLagMs),
    read(signal: AbortSignal) {
      return new Promise<Observation>((resolve, reject) => {
        const req = get(
          {
            host,
            port,
            path,
            agent: false,
            headers: { 'X-Ensay-Job': id },
            maxHeaderSize: 4096,
            signal: AbortSignal.any([signal, AbortSignal.timeout(requestMs)]),
          },
          (res) => {
            const header = res.headers['x-content-type-options']
            let body = ''
            res.on('error', reject)
            res.setEncoding('utf8')
            res.on('data', (chunk) => {
              body += chunk
              if (body.length > 128) res.destroy(new Error('Response too large'))
            })
            res.on('end', () => {
              if (!res.complete) return reject(new Error('Incomplete response'))
              resolve({
                status: res.statusCode ?? 0,
                json: res.headers['content-type'] === 'application/json',
                body,
                policy:
                  header === undefined ? 'missing' : header === 'nosniff' ? 'nosniff' : 'other',
              })
            })
          },
        )
        req.on('error', reject)
      })
    },
    async close() {
      if (!http.listening) return
      const closed = once(http, 'close')
      http.close()
      http.closeAllConnections()
      await closed
    },
  }
}

function monitor() {
  const startCpu = process.cpuUsage()
  const startRss = process.memoryUsage.rss()
  let peakRssBytes = startRss
  let minAvailableBytes = process.availableMemory()
  return {
    workers: Math.min(availableParallelism(), minAvailableBytes < 512 * MiB ? 1 : 4),
    check() {
      peakRssBytes = Math.max(peakRssBytes, process.memoryUsage.rss())
      minAvailableBytes = Math.min(minAvailableBytes, process.availableMemory())
      if (minAvailableBytes < 64 * MiB || peakRssBytes - startRss > 64 * MiB)
        throw new Error('Memory stop limit reached')
    },
    report() {
      const cpu = process.cpuUsage(startCpu)
      return { peakRssBytes, minAvailableBytes, cpuMs: round((cpu.user + cpu.system) / 1000) }
    },
  }
}

async function measure(
  name: Phase,
  total: number,
  workers: number,
  lab: ReturnType<typeof mock>,
  signal: AbortSignal,
  check: () => void,
) {
  lab.begin(name)
  const stop = new AbortController()
  const scoped = AbortSignal.any([signal, stop.signal])
  const latencies: number[] = []
  let next = 0
  let active = 0
  let peakConcurrency = 0
  let healthy = 0
  let unavailable = 0
  let firstHealthyMs: number | null = null
  const statuses = new Set<number>()
  const policies = new Set<Policy>()
  const started = performance.now()
  async function worker() {
    try {
      while (next++ < total) {
        scoped.throwIfAborted()
        active++
        peakConcurrency = Math.max(active, peakConcurrency)
        const start = performance.now()
        const response = await lab.read(scoped)
        const end = performance.now()
        active--
        check()
        latencies.push(end - start)
        statuses.add(response.status)
        policies.add(response.policy)
        if (response.status === 200 && response.json && response.body === '{"available":true}') {
          healthy++
          firstHealthyMs ??= round(end - started)
        } else if (
          response.status === 503 &&
          response.json &&
          response.body === '{"error":"unavailable"}'
        ) {
          unavailable++
        }
      }
    } catch (error) {
      stop.abort(error)
    }
  }
  await Promise.all(Array.from({ length: workers }, worker))
  scoped.throwIfAborted()
  const elapsed = performance.now() - started
  const completed = latencies.length
  const errors = completed - healthy
  latencies.sort((a, b) => a - b)
  const percentile = (rank: number) => round(latencies[Math.ceil((completed * rank) / 100) - 1])
  const policy: Policy = policies.size === 1 ? [...policies][0] : 'other'
  return {
    name,
    completed,
    httpStatus: statuses.size === 1 ? [...statuses][0] : null,
    healthy,
    unavailable,
    errors,
    errorRate: errors / completed,
    peakConcurrency,
    durationMs: round(elapsed),
    requestsPerSecond: round((1000 * completed) / elapsed),
    p50Ms: percentile(50),
    p95Ms: percentile(95),
    p99Ms: percentile(99),
    firstHealthyMs,
    policy,
    injectedDelayMs: delays[name],
  }
}

export type RecoveryReport = Awaited<ReturnType<typeof rehearse>>

export async function rehearse(
  options: { requests: number; concurrency: number },
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  const parsed = settings.safeParse(options)
  if (!parsed.success) throw new RangeError('Use only 6–96 requests and 1–4 concurrent clients')
  if (busy) throw new Error('Recovery experiment already running')
  const { requests, concurrency } = parsed.data
  const started = performance.now()
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(deadlineMs)])
  const resources = monitor()
  resources.check()
  const effectiveConcurrency = Math.min(concurrency, resources.workers)
  const lab = mock()
  busy = true
  try {
    await lab.open()
    const run = (phase: Phase, count: number) =>
      measure(phase, count, effectiveConcurrency, lab, deadline, resources.check)
    const count = Math.floor(requests / 3)
    const baseline = await run('baseline', count)
    const outage = await run('outage', requests - 2 * count)
    const recovery = await run('recovery', count)
    deadline.throwIfAborted()
    const paired = baseline.healthy === count && recovery.healthy === count
    const recovered = paired && outage.unavailable === requests - 2 * count
    const before = baseline.policy
    const after = recovery.policy
    const verified = paired && before === 'missing' && after === 'nosniff'
    return {
      fixture: 'disposable-stock' as const,
      status: recovered && verified ? ('completed' as const) : ('inconclusive' as const),
      requests,
      concurrency,
      effectiveConcurrency,
      durationMs: round(performance.now() - started),
      phases: [baseline, outage, recovery],
      recovered,
      recoveryMs: recovered ? recovery.firstHealthyMs : null,
      degradationMs: round(outage.p50Ms - baseline.p50Ms),
      policy: {
        component: 'GET /api/stock',
        header: 'X-Content-Type-Options',
        before,
        after,
        verified,
        classification:
          baseline.healthy === count && before === 'missing'
            ? 'confirmed omission'
            : 'inconclusive',
        severity: 'low',
        rationale: 'Only fixed synthetic JSON was served. Browser behavior was not exercised.',
        remediation: 'Send nosniff with the correct JSON content type.',
        reference: 'https://fetch.spec.whatwg.org/#x-content-type-options-header',
      },
      resources: { ...resources.report(), maxTimerLagMs: lab.lag() },
      quality:
        'Small local sample. Nearest-rank p99 is the maximum. Fixture and client share one process.',
      deadlineMs,
      requestMs,
    }
  } finally {
    try {
      await lab.close()
    } finally {
      busy = false
    }
  }
}
