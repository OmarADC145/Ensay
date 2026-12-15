import { useMemo, useState } from 'react'
import {
  ArrowUpRight,
  ArrowRight,
  Minus,
  Plus,
  ShieldCheck,
  Download,
  MousePointer2,
} from 'lucide-react'
import { compareConditions, verifyRepair } from '../../packages/protocol/compare.ts'
import { evaluatePolicy, type Policy } from '../../packages/protocol/policy.ts'
import type { Run, RunEvent } from '../../packages/protocol/index.ts'
import { short, seconds } from './common.tsx'
import './lab.css'
import './map.css'

function Gate({
  run,
  previous,
  inspect,
}: {
  run: Run
  previous?: Run
  inspect: (id: number) => void
}) {
  const [limit, change] = useState('')
  const [paired, requirePair] = useState(false)
  const [access, requireAudit] = useState(false)
  const [required, select] = useState('')
  const config: Policy = {
    version: 1,
    engine: run.engine,
    ...(run.securityRevision ? { requireSecurity: true } : {}),
    requireRepair: paired,
    requireAccessibility: access,
    ...(required ? { assertions: [required] } : {}),
    ...(Number(limit) > 0 && Number(limit) <= 60000 ? { maxP95Ms: Number(limit) } : {}),
  }
  const items = Array.from(new Set(run.events.flatMap((e) => (e.assertion ? [e.assertion] : []))))
  const valid = !limit || (Number(limit) > 0 && Number(limit) <= 60000)
  const report = valid ? evaluatePolicy(run, config, paired ? previous : undefined) : null
  return (
    <section className="box pad">
      <div className="row between wrap">
        <h2 className="row">
          <ShieldCheck />
          Release gate
        </h2>
        {report && (
          <strong className={report.decision === 'allowed' ? 'green' : ''}>
            {report.decision.toUpperCase()}
          </strong>
        )}
      </div>
      <p>
        Check this recorded run against a policy. Only the conditions shown here apply. No
        deployment changes.
      </p>
      <div className="map-rules">
        <label>
          Required assertion
          <select
            disabled={run.engine === 'load'}
            value={required}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">No additional check</option>
            {items.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          p95 budget (ms)
          <input
            type="number"
            disabled={!!run.securityRevision}
            min={1}
            max={60000}
            placeholder="Optional"
            value={limit}
            onChange={(e) => change(e.target.value)}
          />
        </label>
        <label>
          <input
            type="checkbox"
            disabled={run.engine === 'load' || !!run.securityRevision}
            checked={access}
            onChange={(e) => requireAudit(e.target.checked)}
          />{' '}
          Require accessibility
        </label>
        <label>
          <input
            type="checkbox"
            disabled={run.engine === 'load'}
            checked={paired}
            onChange={(e) => requirePair(e.target.checked)}
          />{' '}
          Require repair {previous ? 'vs ' + short(previous.id) : '(no baseline)'}
        </label>
      </div>
      {report ? (
        <>
          <dl>
            {report.conditions.map((c, i) => (
              <div key={i}>
                <dt>{c.rule}</dt>
                <dd>
                  {String(c.observed)} · {c.decision}
                  {c.events?.length ? (
                    <button className="textbtn" onClick={() => inspect(c.events![0])}>
                      Event {c.events[0] + 1} ↗
                    </button>
                  ) : null}
                </dd>
              </div>
            ))}
          </dl>
          <a
            className="btn"
            href={
              'data:application/json;charset=utf-8,' +
              encodeURIComponent(JSON.stringify(config, null, 2))
            }
            download="ensay-policy.json"
          >
            <Download />
            Save policy
          </a>
        </>
      ) : (
        <p role="alert">Enter a positive budget through 60000 ms.</p>
      )}
    </section>
  )
}

function label(event: RunEvent) {
  return (
    event.assertion ??
    (event.kind === 'network'
      ? [
          event.message.startsWith('Synthetic ') ? 'Mock' : undefined,
          event.method,
          event.resource,
          event.httpStatus,
        ]
          .filter(Boolean)
          .join(' ') || event.message
      : event.message)
  )
}
function analysis(run: Run) {
  const trace = run.events.map((e, i) => ({ e, i }))
  const actions = trace.filter((t) => t.e.kind === 'action')
  const groups = actions.map(({ e, i }, n) => {
    const id = e.node ?? e.step
    const members = trace
      .slice(i + 1, actions[n + 1]?.i)
      .filter((v) => v.e.node === id || v.e.step === id)
    const checks = members.filter((v) => v.e.kind === 'check')
    const links = members.filter((v) => ['network', 'console'].includes(v.e.kind))
    const response = checks.find((t) => t.e.sourceEvent !== undefined)?.e.sourceEvent
    if (response !== undefined && response !== i && !links.some((v) => v.i === response))
      links.push(trace[response])
    return { action: { e, i }, links, checks }
  })
  const visible = new Set(
    groups.flatMap((group) => [group.action, ...group.links, ...group.checks].map((row) => row.i)),
  )
  const other = trace.filter((v) => !visible.has(v.i))
  const missing = run.flow?.nodes.filter((n) => !actions.some((t) => t.e.node === n.id)) ?? []
  return { trace, groups, other, missing }
}
export default function EvidenceMap({
  run,
  runs,
  inspect,
}: {
  run: Run
  runs: Run[]
  inspect: (index: number) => void
}) {
  const [scale, zoom] = useState(100)
  const [search, filter] = useState('')
  const [index, select] = useState(run.findings[0]?.event ?? 0)
  const { groups, trace, other, missing } = useMemo(() => analysis(run), [run])
  const selected = trace[index]
  const cohort = useMemo(
    () =>
      runs.filter(
        (r) =>
          r.status !== 'running' &&
          !compareConditions(run, r).length &&
          r.securityRevision === run.securityRevision &&
          r.fixed === run.fixed &&
          r.target?.revision === run.target?.revision,
      ),
    [run, runs],
  )
  const previous = runs.find(
    (r) =>
      r.started < run.started &&
      r.status !== 'running' &&
      !compareConditions(run, r).length &&
      (run.securityRevision
        ? r.securityRevision === 'defective'
        : r.fixed !== run.fixed || r.target?.revision !== run.target?.revision),
  )
  const points = trace.filter((t) => !!t.e.point)
  const mobile = run.scenario.profile === 'Mobile'
  const matches = ({ e }: (typeof trace)[number]) =>
    [label(e), e.kind, e.node, e.message].join(' ').toLowerCase().includes(search.toLowerCase())
  function node({ e, i }: (typeof trace)[number]) {
    return (
      <button
        key={i}
        title={e.message}
        className={'trace-node ' + e.outcome}
        aria-pressed={i === index}
        onClick={() => select(i)}
      >
        <span>{label(e)}</span>
        <small>
          {e.kind} · {seconds(e.ms)}
        </small>
      </button>
    )
  }
  if (!selected) return <p>Waiting for the first recorded event.</p>
  const found = run.findings.find((f) => f.event === index)
  const paths = cohort.filter((r) => r.events.some((e) => e.kind === 'action'))
  const fingerprints = new Set(
    paths.map((r) =>
      JSON.stringify(
        r.events.filter((e) => e.kind === 'check').map((e) => [e.assertion, e.outcome, e.decision]),
      ),
    ),
  )
  const rows = groups.filter((g) => [g.action, ...g.links, ...g.checks].some(matches))
  return (
    <div className="stack lab-view">
      <section className="box pad map-summary">
        <div>
          <div className="kicker">Recorded actions</div>
          <h2>{groups.length}</h2>
          <small>{missing.length} local nodes not reached</small>
        </div>
        <div>
          <div className="kicker">Same revision · matched runs</div>
          <h2>
            {cohort.filter((r) => r.status === 'passed').length} / {cohort.length} passed
          </h2>
          <small>Includes cancelled and inconclusive runs</small>
        </div>
        <div>
          <div className="kicker">Distinct check sequences</div>
          <h2>{fingerprints.size}</h2>
          <small>Based on assertion IDs, outcomes and choices</small>
        </div>
      </section>
      <section className="box pad">
        <div className="row wrap between">
          <h2>Observed journey</h2>
          <div className="row wrap">
            <input
              aria-label="Filter evidence"
              type="search"
              placeholder="Filter steps or status"
              value={search}
              onChange={(e) => filter(e.target.value)}
            />
            <button
              className="btn"
              aria-label="Zoom out"
              disabled={scale <= 80}
              onClick={() => zoom(scale - 20)}
            >
              <Minus />
            </button>
            <code>{scale}%</code>
            <button
              className="btn"
              aria-label="Zoom in"
              disabled={scale >= 160}
              onClick={() => zoom(scale + 20)}
            >
              <Plus />
            </button>
          </div>
        </div>
        <p>
          Read left to right. Requests and errors share a recorded step or explicit response
          reference. Timing alone cannot establish a cause.
        </p>
        <div className="map-pane">
          <div
            className="trace-scroll"
            role="region"
            aria-label="Action and response map"
            tabIndex={0}
          >
            <div style={{ fontSize: scale * 0.126 + 'px', minWidth: '39em' }}>
              <div className="trace-row trace-head">
                <span>Action</span>
                <span>Observed signals</span>
                <span>Checks</span>
              </div>
              {rows.map((g) => (
                <div key={g.action.i} className="trace-row">
                  <div>{node(g.action)}</div>
                  <ArrowRight />
                  <div>{g.links.length ? g.links.map(node) : <small>No linked signal</small>}</div>
                  <ArrowRight />
                  <div>{g.checks.length ? g.checks.map(node) : <small>Not tested</small>}</div>
                </div>
              ))}
              {!rows.length && <p>No matching actions.</p>}
            </div>
          </div>
          <div className="lab-detail">
            <div className="kicker">
              Event {index + 1} / {trace.length}
            </div>
            <h3>{found?.title ?? label(selected.e)}</h3>
            <p>{selected.e.message}</p>
            <code>
              {selected.e.outcome} · {seconds(selected.e.ms)}{' '}
              {selected.e.duration !== undefined ? '· ' + selected.e.duration + ' ms' : ''}
            </code>
            {found && <p>{found.advice}</p>}
            {selected.e.sourceEvent !== undefined && (
              <button className="textbtn" onClick={() => select(selected.e.sourceEvent!)}>
                Inspect linked request
              </button>
            )}
            <p>
              <button className="btn" onClick={() => inspect(index)}>
                Open in Time Machine <ArrowUpRight />
              </button>
            </p>
            {previous && (
              <p>
                {verifyRepair(previous, run)
                  ? 'The same failing path passed.'
                  : 'A repair was not established.'}{' '}
                Compared with {short(previous.id)}.
              </p>
            )}
            {missing.length > 0 && (
              <p>Not reached (skipped or interrupted) · {missing.map((n) => n.id).join(', ')}</p>
            )}
          </div>
        </div>
        {other.length > 0 && (
          <details>
            <summary>Other events · {other.length}</summary>
            <div className="map-more">{other.filter(matches).map(node)}</div>
          </details>
        )}
      </section>
      {!!run.flow && (
        <section className="box pad">
          <h2 className="row">
            <MousePointer2 />
            Synthetic journey
          </h2>
          <div className="lab-cols">
            <div>
              <p>
                Reached each step · {paths.length} matched sessions with actions. Branches may
                bypass a step.
              </p>
              {run.flow.nodes.map((n) => {
                const reaches = paths.filter((r) =>
                  r.events.some((e) => e.kind === 'action' && e.node === n.id),
                ).length
                const entry = trace.find((t) => t.e.kind === 'action' && t.e.node === n.id)
                return (
                  <button
                    className="map-funnel"
                    key={n.id}
                    disabled={!entry}
                    onClick={() => entry && inspect(entry.i)}
                  >
                    <span>{n.id}</span>
                    <span className="lab-track">
                      <i
                        style={{ width: (paths.length ? (reaches * 100) / paths.length : 0) + '%' }}
                      />
                    </span>
                    <code>{reaches}</code>
                  </button>
                )
              })}
            </div>
            <div>
              <p>
                Control centers · {points.length} observed in this run. Keyboard and pointer targets
                are estimates.
              </p>
              <div className="map-points" style={{ aspectRatio: mobile ? '390/844' : '1160/760' }}>
                {points.map(({ e, i }) => (
                  <button
                    key={i}
                    aria-label={String(i + 1) + ' · Inspect target ' + e.node}
                    aria-pressed={i === index}
                    title={e.message}
                    style={{
                      left: (e.point!.x / (mobile ? 390 : 1160)) * 100 + '%',
                      top: (e.point!.y / (mobile ? 844 : 760)) * 100 + '%',
                    }}
                    onClick={() => inspect(i)}
                  >
                    {i + 1}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}
      <Gate run={run} previous={previous} inspect={inspect} />
    </div>
  )
}
