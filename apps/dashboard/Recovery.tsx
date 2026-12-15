import { useState, useRef, useEffect } from 'react'
import { FlaskConical, Download, Square, Play, ShieldCheck, Timer } from 'lucide-react'
import type { RecoveryReport } from '../../packages/runner/recovery.ts'
import { api } from './common.tsx'
import './lab.css'

type Metric = 'p50Ms' | 'p95Ms' | 'p99Ms' | 'errorRate' | 'requestsPerSecond'
const measures: Record<Metric, string> = {
  p50Ms: 'Median latency',
  p95Ms: 'p95 latency',
  p99Ms: 'p99 latency',
  errorRate: 'Error rate',
  requestsPerSecond: 'Throughput',
}
const names = ['Baseline', 'Interruption', 'Recovery']

export default function Recovery({ busy }: { busy: boolean }) {
  const [requests, count] = useState(36)
  const [concurrency, workers] = useState(2)
  const [result, show] = useState<RecoveryReport>()
  const [running, set] = useState(false)
  const [notice, report] = useState('')
  const [metric, select] = useState<Metric>('p95Ms')
  const [selected, pick] = useState(1)
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  const job = useRef('')
  async function stop() {
    const active = controller.current
    if (!active) return
    try {
      await api('recovery/cancel', 'POST', { id: job.current })
    } catch {
      active.abort()
    }
  }
  async function measure() {
    if (controller.current) return
    job.current = crypto.randomUUID()
    const next = new AbortController()
    controller.current = next
    set(true)
    report('')
    show(undefined)
    try {
      const r = await api<RecoveryReport>(
        'recovery',
        'POST',
        { id: job.current, requests, concurrency },
        next.signal,
      )
      show(r)
      pick(1)
    } catch (error) {
      report(
        next.signal.aborted || (error instanceof Error && error.message === 'Stopped by operator.')
          ? 'Experiment stopped. No partial result was accepted.'
          : error instanceof Error
            ? error.message
            : 'Could not start the experiment.',
      )
    } finally {
      controller.current = null
      set(false)
    }
  }
  const max = result ? Math.max(...result.phases.map((p) => p[metric]), 0.01) : 1
  const phase = result?.phases[selected]
  const format = (n: number) =>
    metric === 'errorRate'
      ? (n * 100).toFixed(1) + '%'
      : n + (metric === 'requestsPerSecond' ? ' req/s' : ' ms')
  return (
    <div className="stack lab-view">
      <section className="box pad">
        <div className="row kicker">
          <FlaskConical size={16} />
          Isolated fixture · Stock service
        </div>
        <h2>Does the service recover?</h2>
        <p>
          Measure a healthy baseline, a scripted 503 outage and a restored service. Each run creates
          a new local fixture. Your connected app receives no traffic.
        </p>
        <form
          className="row wrap"
          onSubmit={(e) => {
            e.preventDefault()
            void measure()
          }}
        >
          <label>
            Total requests
            <input
              type="number"
              min="6"
              max="96"
              required
              disabled={running}
              value={requests || ''}
              onChange={(e) => count(+e.target.value)}
            />
          </label>
          <label>
            Max clients
            <select
              value={concurrency}
              disabled={running}
              onChange={(e) => workers(+e.target.value)}
            >
              {[1, 2, 3, 4].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          {running ? (
            <button
              type="button"
              className="btn danger"
              key="stop"
              onClick={(e) => {
                e.preventDefault()
                void stop()
              }}
            >
              <Square />
              Stop experiment
            </button>
          ) : (
            <button key="run" type="submit" disabled={busy} className="btn primary">
              <Play />
              Run experiment
            </button>
          )}
        </form>
        <p role="status">
          {running
            ? 'Running the local experiment…'
            : notice ||
              '8 s deadline · The fixture is discarded after each run. Download results before leaving.'}
        </p>
      </section>
      {result && phase && (
        <>
          <section className="box pad">
            <div className="row between wrap">
              <h2 className="row">
                <Timer />
                {result.recovered ? 'Service recovered' : 'Recovery inconclusive'}
              </h2>
              <a
                className="btn"
                href={
                  'data:application/json;charset=utf-8,' +
                  encodeURIComponent(JSON.stringify(result, null, 2))
                }
                download="ensay-recovery.json"
              >
                <Download />
                Export JSON
              </a>
            </div>
            <div className="lab-cols">
              <div>
                <select
                  aria-label="Measurement"
                  value={metric}
                  onChange={(e) => select(e.target.value as Metric)}
                >
                  {Object.entries(measures).map(([k, v]) => (
                    <option value={k} key={k}>
                      {v}
                    </option>
                  ))}
                </select>
                <div className="lab-bars">
                  {result.phases.map((item, i) => (
                    <button key={item.name} aria-pressed={selected === i} onClick={() => pick(i)}>
                      <span>{names[i]}</span>
                      <span className="lab-track">
                        <i style={{ width: (100 * item[metric]) / max + '%' }} />
                      </span>
                      <code>{format(item[metric])}</code>
                    </button>
                  ))}
                </div>
                <p>{result.quality}</p>
              </div>
              <div className="lab-detail">
                <div className="kicker">
                  {names[selected]} · HTTP {phase.httpStatus ?? 'Mixed'}
                </div>
                <dl>
                  {[
                    ['Completed', phase.completed],
                    ['Errors', phase.errors],
                    ['Peak clients', phase.peakConcurrency],
                    ['Added delay', phase.injectedDelayMs + ' ms'],
                    ['Throughput', phase.requestsPerSecond + ' req/s'],
                    [
                      'p50 / p95 / p99',
                      [phase.p50Ms, phase.p95Ms, phase.p99Ms].join(' / ') + ' ms',
                    ],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
            <p>
              First healthy reply after restoration ·{' '}
              {result.recoveryMs === null ? 'unobserved' : result.recoveryMs + ' ms'} ·{' '}
              {result.effectiveConcurrency} of {result.concurrency} requested clients · Node RSS
              peak {Math.round(result.resources.peakRssBytes / 1048576)} MiB · CPU{' '}
              {result.resources.cpuMs} ms
            </p>
          </section>
          <section className="box pad">
            <h3 className="row">
              <ShieldCheck />
              {result.policy.verified ? 'Header correction verified' : 'Header check inconclusive'}
            </h3>
            <code>
              {result.policy.component} · {result.policy.header}
            </code>
            <p>
              {result.policy.before} → {result.policy.after} · {result.policy.classification} ·{' '}
              {result.policy.severity} severity
            </p>
            <p>
              {result.policy.remediation} {result.policy.rationale} This check covers the fixture
              header only.
            </p>
          </section>
        </>
      )}
    </div>
  )
}
