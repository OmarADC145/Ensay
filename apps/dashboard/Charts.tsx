import { useState, useId } from 'react'
import {
  Activity,
  ArrowUpRight,
  Check,
  CircleAlert,
  Clock3,
  Layers3,
  Globe,
  MousePointer2,
  Terminal,
  CheckCheck,
  Radio,
  CircleCheck,
  ZoomIn,
  ZoomOut,
  Download,
} from 'lucide-react'
import { quantile, seconds, Empty, sampleQuantile } from './common.tsx'
import type { Run, RunEvent } from '../../packages/protocol/index.ts'

export function Stats({ runs }: { runs: Run[] }) {
  const completed = runs.filter((r) => r.status !== 'running')
  const scored = completed.filter((r) => ['failed', 'passed'].includes(r.status))
  const p95 = quantile(
    completed.flatMap((r) => r.samples.map((s) => s.latency)),
    0.95,
  )
  const cards = [
    {
      Icon: Layers3,
      name: 'Total runs',
      value: runs.length,
      tone: 'var(--blue)',
      series: completed.map((_, i) => completed.length - i),
      hint: 'Includes active and interrupted runs',
    },
    {
      Icon: CircleCheck,
      name: 'Pass rate',
      value: scored.length
        ? Math.round((100 * scored.filter((r) => r.status === 'passed').length) / scored.length) +
          '%'
        : '—',
      tone: 'var(--accent)',
      series: scored.map(
        (_, i) => scored.slice(i).filter((r) => r.status === 'passed').length / (scored.length - i),
      ),
      hint: 'Passed / (passed + failed)',
    },
    {
      Icon: Clock3,
      name: 'P95 latency',
      value: p95 == null ? '—' : Math.round(p95) + ' ms',
      tone: 'var(--purple)',
      series: completed.filter((r) => r.samples.length).map((r) => sampleQuantile(r, 0.95)),
      hint: '95th percentile of measured requests across retained terminal runs',
    },
    {
      Icon: CircleAlert,
      name: 'Findings',
      value: runs.reduce((n, r) => n + r.findings.length, 0),
      tone: 'var(--red)',
      series: completed.map((r) => r.findings.length),
      hint: 'All finding occurrences in retained runs',
    },
  ]
  return (
    <div className="stats box">
      {cards.map(({ Icon, name, value, tone, series, hint }) => (
        <div key={name} title={hint}>
          <div className="muted row">
            <Icon size={16} style={{ color: tone }} />
            {name}
          </div>
          <div className="row between">
            <strong>{value}</strong>
            {series.length > 1 && <Sparkline series={series.slice(0, 16).reverse()} color={tone} />}
          </div>
        </div>
      ))}
    </div>
  )
}
function Sparkline({ series, color }: { series: number[]; color: string }) {
  const id = useId()
  const min = Math.min(...series),
    max = Math.max(...series)
  const data = series.map((y, i) => [
    (i * 80) / (series.length - 1),
    max === min ? 14 : 24 - ((y - min) * 20) / (max - min),
  ])
  const d = data.map(([x, y], i) => (i ? 'L' + x + ',' + y : 'M' + x + ',' + y)).join(' ')
  return (
    <svg viewBox="0 0 84 32" width="84" height="32" aria-hidden="true" className="spark">
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor={color} stopOpacity=".22" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={d + ' V32 H0Z'} fill={'url(#' + id + ')'} />
      <path d={d} fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx={80} cy={data.at(-1)![1]} r="2.4" fill={color} />
    </svg>
  )
}

export function Latency({ run, seek }: { run: Run; seek: (i: number) => void }) {
  const [index, setIndex] = useState<number>()
  const [zoom, setZoom] = useState(1)
  const [metric, setMetric] = useState('Latency')
  const [center, setCenter] = useState(0.5)
  const id = useId()
  const all = run.samples
  const count = Math.ceil(all.length / zoom)
  const start = Math.max(
    0,
    Math.min(all.length - count, Math.floor(center * all.length - count / 2)),
  )
  const data = all.slice(start, start + count)
  const values = data.map((s, i) =>
    metric === 'Latency'
      ? s.latency
      : quantile(
          all.slice(0, start + i + 1).map((s) => s.latency),
          0.95,
        ),
  )
  const max = Math.max(40, Math.ceil(Math.max(...values) / 40) * 40)
  const duration = Math.max((data.at(-1)?.ms || 0) - (data[0]?.ms || 0), 1)
  const x = (i: number) => ((data[i].ms - data[0].ms) / duration) * 600
  const y = (i: number) => 152 - (values[i] / max) * 150
  const d = data.map((_, i) => (i ? 'L' : 'M') + x(i) + ',' + y(i)).join(' ')
  const selected = index !== undefined && data[index] ? index : undefined
  function at(ms: number) {
    return run.events.reduce(
      (best, e, i) => (Math.abs(e.ms - ms) < Math.abs(run.events[best].ms - ms) ? i : best),
      0,
    )
  }
  return (
    <section className="box graph">
      <div className="row between boxhead">
        <h3 className="row">
          <Activity />
          {metric === 'Latency' ? 'Response time' : 'Running p95'}
        </h3>
        <div className="row">
          <button
            className="icon tiny"
            title="Zoom out"
            aria-label="Zoom out"
            disabled={zoom === 1}
            onClick={() => setZoom(zoom / 2)}
          >
            <ZoomOut />
          </button>
          <button
            className="icon tiny"
            title="Zoom in"
            aria-label="Zoom in"
            disabled={count < 8}
            onClick={() => {
              setCenter((start + (selected ?? count / 2)) / all.length)
              setZoom(zoom * 2)
            }}
          >
            <ZoomIn />
          </button>
          <select
            aria-label="Metric"
            className="smallselect"
            value={metric}
            onChange={(e) => setMetric(e.target.value)}
          >
            <option>Latency</option>
            <option>P95</option>
          </select>
        </div>
      </div>
      {data.length < 2 ? (
        <Empty>
          {run.status === 'running' ? 'Waiting for samples' : 'A chart requires two samples'}
        </Empty>
      ) : (
        <>
          <div className="chartkey row">
            <span className="dot" />
            <span>{run.target ? 'Local GET responses' : 'GET /api/stock'}</span>
            <span className="muted">·</span>
            {all.length} samples
            <a
              className="icon tiny end"
              download="latency.csv"
              title="Export CSV"
              aria-label="Export CSV"
              href={
                'data:text/csv;charset=utf-8,' +
                encodeURIComponent(
                  'elapsed_ms,latency_ms,ok\n' +
                    all.map((s) => [s.ms, s.latency, s.ok].join(',')).join('\n'),
                )
              }
            >
              <Download />
            </a>
          </div>
          <div
            className="plot"
            role="slider"
            aria-label="Probe timeline. Enter to inspect nearest event"
            aria-valuenow={selected ?? 0}
            aria-valuemin={0}
            aria-valuemax={data.length - 1}
            aria-valuetext={Math.round(values[selected ?? 0]) + ' ms'}
            tabIndex={0}
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect(),
                px = ((e.clientX - rect.left) / rect.width) * 600
              setIndex(
                data.reduce(
                  (best, _, i) => (Math.abs(x(i) - px) < Math.abs(x(best) - px) ? i : best),
                  0,
                ),
              )
            }}
            onMouseLeave={() => setIndex(undefined)}
            onClick={() => {
              if (selected !== undefined && run.events.length) seek(at(data[selected].ms))
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                e.preventDefault()
                setIndex(
                  Math.max(
                    0,
                    Math.min(data.length - 1, (selected ?? 0) + (e.key === 'ArrowLeft' ? -1 : 1)),
                  ),
                )
              }
              if (e.key === 'Enter' && run.events.length) seek(at(data[selected ?? 0].ms))
            }}
          >
            {[0, 1, 2, 3, 4].map((i) => (
              <div className="gridline" key={i} style={{ top: i * 25 + '%' }}>
                <span>{(max * (4 - i)) / 4} ms</span>
                <small style={{ left: i * 25 + '%' }}>
                  {((data[0].ms + (duration * i) / 4) / 1000).toFixed(1)}s
                </small>
              </div>
            ))}
            <svg viewBox="0 0 600 152" preserveAspectRatio="none">
              <defs>
                <linearGradient id={id} x2="0" y2="1">
                  <stop stopColor="var(--accent)" stopOpacity=".32" />
                  <stop offset="1" stopColor="var(--accent)" stopOpacity=".015" />
                </linearGradient>
              </defs>
              <path fill={'url(#' + id + ')'} d={d + 'V152 H0Z'} />
              <path
                d={d}
                fill="none"
                stroke="var(--accent)"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
                strokeLinejoin="round"
              />
            </svg>
            {selected !== undefined && (
              <div className="guide" style={{ left: x(selected) / 6 + '%' }}>
                <i style={{ top: y(selected) / 1.52 + '%' }} />
                <span style={x(selected) > 365 ? { right: 8 } : { left: 8 }}>
                  {seconds(data[selected].ms)} · {values[selected].toFixed(1)} ms
                </span>
              </div>
            )}
          </div>
          {zoom > 1 && (
            <input
              type="range"
              aria-label="Pan through samples"
              value={center}
              onChange={(e) => setCenter(+e.target.value)}
              min="0"
              max="1"
              step=".01"
            />
          )}
        </>
      )}
    </section>
  )
}
export function EventRow({
  event: e,
  open,
  active,
}: {
  event: RunEvent
  open: () => void
  active?: boolean
}) {
  const Icon =
    e.outcome === 'error'
      ? CircleAlert
      : {
          network: Globe,
          action: MousePointer2,
          system: Radio,
          console: Terminal,
          check: CheckCheck,
        }[e.kind]
  return (
    <button
      className={'event row ' + (active ? 'selected ' : '') + e.outcome}
      title={e.message}
      onClick={open}
    >
      <Icon size={15} />
      <span>{e.message}</span>
      <time>{seconds(e.ms)}</time>
      {active && <Check size={13} />}
    </button>
  )
}
export function Stream({ run, seek }: { run: Run; seek: (i: number) => void }) {
  return (
    <section className="box stream">
      <div className="row between boxhead">
        <h3 className="row">
          <Radio />
          Event stream
        </h3>
        <button className="textbtn" onClick={() => seek(Math.max(run.events.length - 1, 0))}>
          View all <ArrowUpRight size={14} />
        </button>
      </div>
      {run.events.length ? (
        run.events
          .slice(-6)
          .reverse()
          .map((e, i) => (
            <EventRow event={e} key={i} open={() => seek(run.events.length - i - 1)} />
          ))
      ) : (
        <Empty>Waiting for events</Empty>
      )}
    </section>
  )
}
