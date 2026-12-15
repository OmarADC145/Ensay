import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeftRight,
  ArrowUpRight,
  CheckCheck,
  Columns2,
  Info,
  MoveHorizontal,
  Scan,
  SplitSquareHorizontal,
} from 'lucide-react'
import { type Run } from '../../packages/protocol/index.ts'
import {
  Empty,
  nameOf,
  sampleQuantile,
  seconds,
  short,
  shot,
  StatusPill,
  timestamp,
} from './common.tsx'
import { verifyRepair, compareConditions, findBaseline, pairedFrames } from './comparison.ts'
import './compare.css'

type Inspect = (run: Run, index: number) => void
type Pair = { a: Run; b: Run; inspect: Inspect }

function Pixels({ before, after }: { before: string; after: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [report, setReport] = useState('Comparing pixels…')
  useEffect(() => {
    let cancelled = false
    const canvas = ref.current!
    const first = new Image()
    const second = new Image()
    first.src = shot(before)
    second.src = shot(after)
    async function compare() {
      await Promise.all([first.decode(), second.decode()])
      if (cancelled) return
      const { width, height } = first
      if (width !== second.width || height !== second.height) {
        setReport('Pixel comparison requires equal dimensions.')
        return
      }
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) throw Error()
      ctx.drawImage(first, 0, 0)
      const left = ctx.getImageData(0, 0, width, height)
      ctx.clearRect(0, 0, width, height)
      ctx.drawImage(second, 0, 0)
      const right = ctx.getImageData(0, 0, width, height)
      const oldPixels = new Uint32Array(left.data.buffer)
      const pixels = new Uint32Array(right.data.buffer)
      let count = 0
      for (let i = 0; i < pixels.length; i++) {
        if (oldPixels[i] === pixels[i]) right.data[i * 4 + 3] = 48
        else {
          count++
          const j = i * 4
          right.data[j] = 210
          right.data[j + 1] = 35
          right.data[j + 2] = 117
          right.data[j + 3] = 255
        }
      }
      ctx.putImageData(right, 0, 0)
      setReport(
        `${count.toLocaleString('en-US')} of ${pixels.length.toLocaleString('en-US')} pixels changed. Pink marks any RGBA difference, including font rendering.`,
      )
    }
    void compare().catch(() => {
      if (!cancelled) setReport('Could not compare both captures.')
    })
    return () => {
      cancelled = true
    }
  }, [before, after])
  return (
    <div className="cp-pixels">
      <canvas ref={ref} aria-label="Pixel differences" />
      <p role="status">{report}</p>
    </div>
  )
}

function Captures({ a, b, inspect }: Pair) {
  const pairs = pairedFrames(a, b)
  const [key, setKey] = useState('')
  const [split, setSplit] = useState(50)
  const [mode, setMode] = useState<'Slider' | 'Side by side' | 'Pixels'>('Slider')
  const frame =
    pairs.find((x) => x.before.key === key) ??
    pairs.find((x) => x.before.event.outcome !== x.after.event.outcome) ??
    pairs.at(-1)
  const sameSize = (a.scenario.profile === 'Mobile') === (b.scenario.profile === 'Mobile')
  const view = sameSize ? mode : 'Side by side'
  if (!frame) return null
  const { before, after } = frame
  const left = <img alt={'A · ' + before.event.message} src={shot(before.shot)} />
  const right = <img alt={'B · ' + after.event.message} src={shot(after.shot)} />
  return (
    <section className="box cp-shots">
      <div className="row between cp-tools">
        <select
          aria-label="Compare step"
          value={before.key}
          onChange={(e) => setKey(e.target.value)}
        >
          {pairs.map(({ before }, i) => (
            <option key={before.key} value={before.key}>
              {String(i + 1).padStart(2, '0')} · {before.label}
            </option>
          ))}
        </select>
        <div className="row cp-switch">
          {(
            [
              ['Slider', SplitSquareHorizontal],
              ['Side by side', Columns2],
              ['Pixels', Scan],
            ] as const
          ).map(([name, Icon]) => (
            <button
              key={name}
              title={name}
              aria-label={name}
              aria-pressed={view === name}
              onClick={() => setMode(name)}
              disabled={!sameSize && name !== 'Side by side'}
            >
              <Icon size={16} />
            </button>
          ))}
        </div>
      </div>
      <div className="cp-stage">
        {view === 'Side by side' ? (
          <div className="cp-side">
            {left}
            {right}
          </div>
        ) : view === 'Pixels' ? (
          <Pixels key={before.key} before={before.shot} after={after.shot} />
        ) : (
          <div className="cp-slider">
            {right}
            <div style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}>{left}</div>
            <span style={{ left: split + '%' }}>
              <MoveHorizontal size={15} />
            </span>
            <input
              type="range"
              value={split}
              aria-label="Reveal baseline"
              aria-valuetext={`${split}% baseline`}
              onChange={(e) => setSplit(+e.target.value)}
            />
          </div>
        )}
      </div>
      <div className="cp-captions">
        <button onClick={() => inspect(a, before.index)}>
          A · {before.event.message}
          <ArrowUpRight size={14} />
        </button>
        <button onClick={() => inspect(b, after.index)}>
          B · {after.event.message}
          <ArrowUpRight size={14} />
        </button>
      </div>
      <p>
        Paired by step and occurrence.{' '}
        {sameSize
          ? 'Inspect either caption to open its evidence.'
          : 'Different viewport sizes require side by side review.'}
      </p>
    </section>
  )
}

function Result({ a, b, inspect }: Pair) {
  const verified = verifyRepair(a, b)
  const mismatch = compareConditions(a, b)
  const explanation =
    a.securityRevision && !mismatch.length
      ? verified
        ? 'All twelve controls failed on the defective fixture and passed on the later corrected revision. This result covers the built-in cases only.'
        : 'Select a defective baseline and a later corrected fixture with complete matching checks.'
      : verified
        ? a.target
          ? 'The failed assertion passed on the later revision with matching actions and checks. This is evidence for this flow only.'
          : 'The same checkout failed with HTTP 422 on A. B returned HTTP 201 and passed the receipt check.'
        : mismatch.length
          ? 'Different ' +
            mismatch.join(', ') +
            '. Review these runs separately before drawing conclusions.'
          : a.engine === 'load'
            ? 'One observed load test per side. Repeat under the same host conditions to assess a trend.'
            : a.target
              ? 'Compare a failed run with a later passing revision on the same port, with the same flow and complete checks.'
              : 'For verification, compare a failing original checkout with a later passing patch, including the receipt check.'
  const findings = [...new Set([...a.findings, ...b.findings].map((f) => f.id))]
  const p95 = (run: Run) =>
    run.samples.length ? Math.round(sampleQuantile(run, 0.95)) + ' ms' : '—'
  const series: [string, (run: Run) => string][] = [
    ['Duration', (r) => seconds(r.duration)],
    [a.target ? 'Resource p95' : 'Stock p95', p95],
    [a.target ? 'Samples' : 'Probes', (r) => String(r.samples.length)],
    ['Findings', (r) => String(r.findings.length)],
  ]
  if (a.securityRevision && b.securityRevision) {
    series.splice(
      1,
      2,
      ['Revision', (r) => r.securityRevision!],
      ['Checks', (r) => String(r.events.filter((e) => e.kind === 'check').length)],
    )
  } else if (a.engine !== 'load' || b.engine !== 'load') {
    series.push(
      ['Profile', (r) => (r.engine === 'load' ? '—' : r.scenario.profile)],
      ['Network', (r) => (r.engine === 'load' ? '—' : r.scenario.network)],
    )
  }
  if (!a.securityRevision && !b.securityRevision)
    series.push(['Seed', (r) => String(r.scenario.seed)])
  return (
    <>
      <div className={'box cp-verdict' + (verified ? ' cp-verified' : '')} role="status">
        {verified ? <CheckCheck size={19} /> : <Info size={17} />}
        <div>
          <strong>
            {verified
              ? a.securityRevision
                ? 'Fixture correction verified'
                : a.target
                  ? 'Local repair verified'
                  : 'Checkout fix verified'
              : mismatch.length
                ? 'Conditions differ'
                : 'Observed differences'}
          </strong>
          <p>{explanation}</p>
        </div>
      </div>
      <div className={'cp-results' + (pairedFrames(a, b).length ? ' cp-with-frames' : '')}>
        <Captures a={a} b={b} inspect={inspect} />
        <div className="cp-details">
          <section className="box">
            <div className="cp-table" role="table" aria-label="Observed results">
              <div role="row">
                <strong role="columnheader">Metric</strong>
                <strong role="columnheader">A</strong>
                <strong role="columnheader">B</strong>
              </div>
              {series.map(([label, field]) => (
                <div role="row" key={label}>
                  <span role="rowheader">{label}</span>
                  <span role="cell">{field(a)}</span>
                  <span role="cell">{field(b)}</span>
                </div>
              ))}
            </div>
            <p>
              {a.target || b.target
                ? 'Local app samples measure GET response time. The demo measures stock probes. Compare matching engines only.'
                : 'Each p95 summarizes one run of local stock probes.'}{' '}
              Timing differences may reflect host load.
            </p>
          </section>
          {a.target && b.target && (
            <section className="box cp-findings">
              <strong>Assertion timeline</strong>
              <p>Choose a recorded check to inspect it. Times are relative to each run.</p>
              {Array.from(
                new Set(
                  [...a.events, ...b.events].flatMap((e) => (e.assertion ? [e.assertion] : [])),
                ),
              ).map((id) => (
                <div key={id} className="pair-check">
                  <code>{id}</code>
                  {[a, b].map((r, i) => {
                    const at = r.events.findIndex((e) => e.assertion === id)
                    const e = r.events[at]
                    const side = i ? 'B' : 'A'
                    return e ? (
                      <button
                        key={side}
                        onClick={() => inspect(r, at)}
                        aria-label={side + ' · ' + e.outcome + ' · ' + seconds(e.ms) + ' ' + id}
                      >
                        {side} · {e.outcome} · {seconds(e.ms)}
                      </button>
                    ) : (
                      <small key={side}>{side} · Not tested</small>
                    )
                  })}
                </div>
              ))}
            </section>
          )}
          <section className="box cp-findings">
            <strong>Finding changes</strong>
            {!findings.length && <p>No findings recorded in either run.</p>}
            {findings.map((id) => {
              const x = a.findings.find((f) => f.id === id)
              const y = b.findings.find((f) => f.id === id)
              const record = y ?? x!
              return (
                <button key={id} onClick={() => inspect(y ? b : a, record.event)}>
                  <span>{x && y ? 'Both' : x ? 'A only' : 'B only'}</span>
                  {record.title}
                  <ArrowUpRight size={14} />
                </button>
              )
            })}
          </section>
        </div>
      </div>
    </>
  )
}

export default function Compare({
  runs,
  run,
  inspect,
}: {
  runs: Run[]
  run: Run
  inspect: Inspect
}) {
  const [candidate, setCandidate] = useState(run.id)
  const [baseline, setBaseline] = useState<string>()
  const options = runs.filter((r) => r.projectId === run.projectId)
  const b = options.find((r) => r.id === candidate) ?? run
  const a = options.find((r) => r.id === baseline && r.id !== b.id) ?? findBaseline(options, b)
  if (!a)
    return (
      <div className="box">
        <Empty>Run a second simulation in this project to compare results.</Empty>
      </div>
    )
  function select(active: Run, other: Run, label: string, change: (id: string) => void) {
    return (
      <section className="box cp-select">
        <div className="row between">
          <strong>{label}</strong>
          <StatusPill status={active.status} />
        </div>
        <select aria-label={label} value={active.id} onChange={(e) => change(e.target.value)}>
          {options.map((r) => (
            <option disabled={r.id === other.id} key={r.id} value={r.id}>
              {short(r.id)} · {nameOf(r)} ·{' '}
              {r.securityRevision ?? r.target?.revision ?? (r.fixed ? 'Patched' : 'Original')}
            </option>
          ))}
        </select>
        <p>
          {timestamp(active.started)} · {active.browser || 'No browser recorded'}
        </p>
      </section>
    )
  }
  return (
    <div className="compare">
      <div className="cp-pickers">
        {select(a, b, 'A · Baseline', setBaseline)}
        <button
          className="btn"
          aria-label="Swap runs"
          title="Swap runs"
          onClick={() => {
            setCandidate(a.id)
            setBaseline(b.id)
          }}
        >
          <ArrowLeftRight size={16} />
        </button>
        {select(b, a, 'B · Candidate', (id) => {
          setBaseline(a.id)
          setCandidate(id)
        })}
      </div>
      <Result key={a.id + '-' + b.id} a={a} b={b} inspect={inspect} />
    </div>
  )
}
