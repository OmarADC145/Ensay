import { Explain } from './Intelligence.tsx'
import { useEffect, useRef, useState } from 'react'
import {
  Activity,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Dna,
  Download,
  GitCompareArrows,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  Trash2,
  Wrench,
  ZoomIn,
} from 'lucide-react'
import { explain } from '../../packages/model-adapters/index.ts'
import type { Run } from '../../packages/protocol/index.ts'
import { EventRow, Latency } from './Charts.tsx'
import {
  Empty,
  nameOf,
  short,
  StatusPill,
  seconds,
  shot,
  proof,
  sampleQuantile,
  timestamp,
} from './common.tsx'
interface Props {
  run: Run
  previous?: Run
  initial?: number
  dna: boolean
  busy: boolean
  now: number
  inspect: (i: number) => void
  cancel: () => void
  replay: () => void
  compare: () => void
  review: () => void
  remove: () => void
  graph: () => void
  expertDefault: boolean
}
function Graph({
  initial,
  run,
  previous,
  inspect,
}: {
  run: Run
  previous?: Run
  inspect: (index: number) => void
  initial?: number
}) {
  const [index, set] = useState(
    Math.max(
      0,
      run.findings.findIndex((f) => f.event === initial),
    ),
  )
  const [selected, focus] = useState<number>()
  const f = run.findings[index]
  if (!f) return <Empty>No finding to correlate for this run.</Empty>
  const event = run.events[f.event]
  const chain = run.events
    .map((e, i) => ({ ...e, i }))
    .filter(
      (e) =>
        e.i === f.event ||
        e.i === event.sourceEvent ||
        (e.i <= f.event &&
          ((e.node && e.node === event.node) || (e.step && e.step === event.step)) &&
          e.ms >= event.ms - 5000),
    )
    .slice(-7)
  const chosen = run.events[selected ?? f.event]
  return (
    <section className="box pad stack">
      <div className="row wrap">
        <span className="pill failed">{f.severity}</span>
        <select
          aria-label="Finding"
          value={index}
          onChange={(e) => {
            set(+e.target.value)
            focus(undefined)
          }}
        >
          {run.findings.map((item, i) => (
            <option key={i} value={i}>
              {item.title}
            </option>
          ))}
        </select>
      </div>
      <p>{f.detail}</p>
      <div className="chain">
        {chain.map((e, i) => (
          <div className="row" key={e.i}>
            {i > 0 && <ArrowRight />}
            <button
              className={e.i === (selected ?? f.event) ? 'selected' : ''}
              onClick={() => focus(e.i)}
            >
              <div className={'kicker ' + (e.outcome === 'error' ? 'danger' : '')}>
                {e.kind} · {seconds(e.ms)}
              </div>
              {e.message}
            </button>
          </div>
        ))}
      </div>
      <div className="row wrap">
        <code>{chosen.message}</code>
        <button className="btn end" onClick={() => inspect(selected ?? f.event)}>
          Inspect event <ArrowRight />
        </button>
      </div>
      <div>
        <h2 className="minor">Evidence boundary</h2>
        <p>
          <code>{event.assertion ?? f.id}</code> ·{' '}
          {previous
            ? previous.findings.some((v) => v.id === f.id)
              ? 'Also recorded in ' + short(previous.id)
              : 'Not recorded in ' + short(previous.id)
            : 'No earlier run'}
          . Arrows show recorded order within this step (last five seconds, up to seven events).
          Recurrence alone cannot identify a cause.
        </p>
        <p>
          {chain.some((v) => v.kind === 'network' && v.outcome === 'error')
            ? 'An unsuccessful request coincided with this step. Compare the response and UI checks on a repeat run.'
            : chain.some((v) => v.kind === 'console')
              ? 'A browser error coincided with this step. Inspect the same action with a clean session.'
              : run.target
                ? 'The trace cannot distinguish delayed rendering, a changed selector and incorrect application state. Check each separately.'
                : 'Cause unknown. Compare one change at a time.'}
        </p>
        <h2 className="minor">How to test it</h2>
        <p>{f.advice}</p>
        <Explain
          target={{ kind: 'run', run: run.id, index: run.findings.indexOf(f) }}
          jump={() => inspect(f.event)}
        />
        {f.id === 'checkout-contract' && (
          <p>
            An incompatible API or a malformed payload could explain a rejection. Keep the API fixed
            and compare the two demo requests.
          </p>
        )}
      </div>
    </section>
  )
}
function Intelligence({
  run,
  previous,
  jump,
}: {
  run: Run
  previous?: Run
  jump: (i: number) => void
}) {
  const [question, set] = useState('')
  const [custom, ask] = useState('')
  const result = question ? explain(run, question, previous) : null
  return (
    <section className="box pad stack">
      <h3 className="row">
        <Sparkles />
        ENSAY Intelligence
      </h3>
      <div className="muted">
        Local rules · {previous ? 'Compared with ' + short(previous.id) : 'Single run'}
      </div>
      <div className="row wrap">
        {[
          'Why did this fail?',
          'What should I fix first?',
          'How do I reproduce it?',
          'What changed?',
        ].map((q) => (
          <button key={q} className="btn" onClick={() => set(q)}>
            {q}
          </button>
        ))}
      </div>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          set(custom)
        }}
      >
        <input
          value={custom}
          maxLength={240}
          aria-label="Ask about this run"
          onChange={(e) => ask(e.target.value)}
          placeholder="Ask about this run"
        />
        <button className="btn">Ask</button>
      </form>
      {result && (
        <div aria-live="polite">
          <p>{result.answer}</p>
          <div className="row wrap">
            {result.events.map((i) => (
              <button className="btn" key={i} onClick={() => jump(i)}>
                Event {i + 1} ↗
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
export default function Inspect({
  run,
  previous,
  initial,
  dna,
  busy,
  inspect,
  cancel,
  replay,
  compare,
  review,
  remove,
  graph,
  expertDefault,
}: Props) {
  const live = run.status === 'running'
  const events = run.events
  const last = events.length - 1
  const [index, set] = useState(initial)
  const [playing, play] = useState(false)
  const [filter, choose] = useState('')
  const [expert, toggle] = useState(expertDefault)
  const [speed, changeSpeed] = useState(1)
  const list = useRef<HTMLDivElement>(null)
  const timeline = useRef<HTMLElement>(null)
  const current = Math.min(last, index ?? (!live ? run.findings[0]?.event : undefined) ?? last)
  const e = events[current]
  const frame = events
    .slice(0, current + 1)
    .reverse()
    .find((item) => item.shot)
  function jump(i: number, scroll = false) {
    set(Math.max(0, Math.min(last, i)))
    play(false)
    if (scroll) timeline.current?.scrollIntoView({ block: 'start' })
  }
  useEffect(() => {
    if (!playing) return
    if (current >= last) {
      play(false)
      return
    }
    const timer = setTimeout(
      () => set(current + 1),
      Math.max(160, Math.min(2000, events[current + 1].ms - events[current].ms)) / speed,
    )
    return () => clearTimeout(timer)
  }, [playing, current, last, events, speed])
  useEffect(() => {
    const el = list.current?.querySelector<HTMLElement>('.selected')
    if (el && list.current) list.current.scrollTop = el.offsetTop - list.current.clientHeight / 2
  }, [current, filter])
  const order = run.findings.find((f) => f.id === 'checkout-contract')
  if (dna) return <Graph initial={initial} run={run} previous={previous} inspect={inspect} />
  return (
    <div className="stack">
      <div className="row between wrap">
        <div>
          <div className="row">
            <h2>{nameOf(run)}</h2>
            <StatusPill status={run.status} />
          </div>
          <p className="subtle">
            {short(run.id)} · {timestamp(run.started)} ·{' '}
            {run.target
              ? run.target.revision + ' · ' + run.scenario.profile
              : run.engine === 'journey'
                ? (run.fixed ? 'Patched' : 'Original') + ' · ' + run.scenario.profile
                : run.securityRevision
                  ? 'Security · ' + run.securityRevision
                  : 'Local stock'}{' '}
            · {seconds(run.duration)}
          </p>
        </div>
        <div className="row wrap">
          {live ? (
            <button className="btn danger" onClick={cancel}>
              <Square />
              Stop run
            </button>
          ) : (
            <>
              <button className="icon" aria-label="Delete run" onClick={remove}>
                <Trash2 />
              </button>
              <a className="btn" href={proof(run)} download>
                <Download />
                Export proof
              </a>
              <button className="btn" disabled={busy} onClick={replay}>
                <RotateCcw />
                Re-run
              </button>
              <button className={'btn ' + (!order ? 'primary' : '')} onClick={compare}>
                <GitCompareArrows />
                Compare
              </button>
              {order && (
                <button disabled={busy} className="btn primary" onClick={review}>
                  <Wrench />
                  Review fix
                </button>
              )}
            </>
          )}
        </div>
      </div>
      {(run.securityRevision ? run.findings.filter((f) => f.event === current) : run.findings).map(
        (f, i) => (
          <div key={i} className="notice found">
            <div>
              <button className="plain danger" onClick={() => jump(f.event)}>
                {f.title}
              </button>
              <p>
                {f.detail} {f.advice}
              </p>
              {!live && (
                <Explain
                  target={{ kind: 'run', run: run.id, index: run.findings.indexOf(f) }}
                  jump={() => jump(f.event)}
                />
              )}
            </div>
            <button className="btn end" onClick={graph}>
              <Dna />
              Failure DNA
            </button>
          </div>
        ),
      )}
      {run.status === 'inconclusive' && (
        <div className="notice danger">
          {events.findLast((x) => x.outcome === 'error')?.message ?? 'Unable to complete the test'}
        </div>
      )}
      {e ? (
        <section ref={timeline} className="box playback">
          <div className="player">
            <div className="frame">
              {frame?.shot ? (
                <>
                  <img src={shot(frame.shot)} alt={frame.message} />
                  <a
                    className="btn zoom"
                    aria-label={seconds(frame.ms) + ' · Open full screenshot'}
                    rel="noreferrer"
                    target="_blank"
                    href={shot(frame.shot)}
                  >
                    <ZoomIn />
                    {seconds(frame.ms)}
                  </a>
                </>
              ) : (
                <Empty>
                  {run.target && !run.target.screenshots ? (
                    <div className="steplist">
                      <div className="kicker">Private session · No snapshots</div>
                      <h2>{e.message}</h2>
                      <p>
                        {seconds(e.ms)} · Event {current + 1}
                      </p>
                      {run.flow?.nodes.map((n) => {
                        const i = events.findIndex((v) => v.node === n.id && v.kind === 'check')
                        return (
                          <button
                            key={n.id}
                            disabled={i < 0}
                            onClick={() => jump(i)}
                            className={
                              'event row ' +
                              (n.id === e.node ? 'selected ' : '') +
                              (events[i]?.outcome || '')
                            }
                          >
                            <span>{n.id}</span>
                            <time>
                              {n.op} · {events[i]?.outcome ?? 'unobserved'}
                            </time>
                          </button>
                        )
                      })}
                    </div>
                  ) : run.securityRevision ? (
                    <div>
                      <h3>Security lab · {run.securityRevision}</h3>
                      <p>{e?.message}</p>
                      <code>{e?.assertion}</code>
                    </div>
                  ) : run.engine === 'load' ? (
                    'HTTP probes · No browser frames'
                  ) : live ? (
                    'Waiting for the first screenshot…'
                  ) : (
                    'No frame at this event'
                  )}
                </Empty>
              )}
            </div>
            <div className="transport">
              <div className="row between" style={{ marginBottom: 10 }}>
                <span className="muted">
                  {frame ? 'Discrete snapshots' : 'Recorded events'} ·{' '}
                  {events.filter((evt) => evt.outcome === 'error').length} errors
                </span>
                <select
                  className="smallselect"
                  aria-label="Playback speed"
                  value={speed}
                  onChange={(e) => changeSpeed(+e.target.value)}
                >
                  {[0.5, 1, 2, 4].map((n) => (
                    <option key={n} value={n}>
                      {n}×
                    </option>
                  ))}
                </select>
              </div>
              <div className="ticks">
                {events.map((evt, i) => (
                  <button
                    title={evt.message}
                    className={
                      (evt.outcome === 'error' ? 'bad ' : '') + (i === current ? 'on' : '')
                    }
                    key={i}
                    onClick={() => jump(i)}
                    aria-label={'Event ' + (i + 1)}
                  />
                ))}
              </div>
              <div className="row">
                <button
                  className="icon"
                  aria-label="Previous event"
                  disabled={current <= 0}
                  onClick={() => jump(current - 1)}
                >
                  <ChevronLeft />
                </button>
                <button
                  className="icon"
                  aria-label={playing ? 'Pause' : 'Play timeline'}
                  onClick={() => {
                    if (current === last) set(0)
                    play(!playing)
                  }}
                >
                  {playing ? <Pause /> : <Play fill="currentColor" />}
                </button>
                <button
                  className="icon"
                  disabled={current === last}
                  aria-label="Next event"
                  onClick={() => jump(current + 1)}
                >
                  <ChevronRight />
                </button>
                <input
                  aria-label="Timeline"
                  type="range"
                  min={0}
                  max={last}
                  value={current}
                  onChange={(ev) => jump(+ev.target.value)}
                />
                <code>
                  {seconds(e.ms)} / {seconds(run.duration)}
                </code>
                {live && (
                  <button className="textbtn" onClick={() => set(undefined)}>
                    Live
                  </button>
                )}
              </div>
            </div>
          </div>
          <div className="log">
            <div className="boxhead row between">
              <h3>Events · {events.length}</h3>
              <select
                aria-label="Filter events"
                className="smallselect"
                value={filter}
                onChange={(ev) => choose(ev.target.value)}
              >
                <option value="">All</option>
                {['error', 'action', 'network', 'console', 'check', 'system'].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </div>
            <div ref={list} className="eventlist">
              {events.map(
                (evt, i) =>
                  (!filter || evt.kind === filter || evt.outcome === filter) && (
                    <EventRow key={i} event={evt} open={() => jump(i)} active={i === current} />
                  ),
              )}
            </div>
          </div>
          <div className="row details wrap">
            <code>
              #{current + 1} · {e.kind} · {seconds(e.ms)}
            </code>
            <span className={e.outcome === 'error' ? 'danger' : ''}>{e.message}</span>
            <button className="textbtn end" onClick={() => toggle(!expert)}>
              {expert ? 'Hide details' : 'Technical details'}
            </button>
            {expert && (
              <pre>
                {JSON.stringify(
                  {
                    event: e,
                    browser: run.browser,
                    scenario: run.securityRevision
                      ? { revision: run.securityRevision }
                      : (run.flow ?? run.scenario),
                    target: run.target,
                    environment: run.environment,
                    engine: run.engine,
                    runId: run.id,
                  },
                  null,
                  2,
                )}
              </pre>
            )}
          </div>
        </section>
      ) : (
        <Empty>Starting local session…</Empty>
      )}
      {!run.securityRevision && (
        <div className="overview">
          <Latency run={run} seek={(i) => jump(i, true)} />
          <section className="box pad">
            <h3 className="row">
              <Activity />
              {run.target ? 'Local app responses' : 'Stock endpoint'}
            </h3>
            <p>
              {run.target
                ? 'Round trips for same-origin resources, including page assets. Browser caching is disabled.'
                : 'Measured round trips from the local runner, including the simulated service delay.'}
            </p>
            <div className="row between">
              {[50, 95, 99].map((n) => (
                <div key={n}>
                  <code>p{n}</code>
                  <h2>{sampleQuantile(run, n / 100) ?? '—'} ms</h2>
                </div>
              ))}
            </div>
            <p>
              {run.samples.length} requests · {run.samples.filter((s) => !s.ok).length} errors
            </p>
          </section>
        </div>
      )}
      <Intelligence run={run} previous={previous} jump={(i) => jump(i, true)} />
    </div>
  )
}
