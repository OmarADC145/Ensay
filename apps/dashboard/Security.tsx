import { useState } from 'react'
import { ArrowUpRight, Download, Play, ShieldCheck } from 'lucide-react'
import type { Run } from '../../packages/protocol/index.ts'
import { rules, revisions, type SecurityRevision } from '../../packages/protocol/security.ts'
import { verifyRepair } from '../../packages/protocol/compare.ts'
import { proof, short } from './common.tsx'
import './security.css'

const labels = { healthy: 'Healthy', defective: 'Defective', corrected: 'Corrected' }
type Props = {
  runs: Run[]
  busy: boolean
  start: (revision: SecurityRevision) => void
  inspect: (run: Run, index: number) => void
  open: (page: 'Compare runs' | 'Failure DNA' | 'Evidence map', r: Run, index?: number) => void
}
export default function Security({ runs, busy, start, inspect, open }: Props) {
  const [id, select] = useState(0)
  const rule = rules[id]
  const history = runs.filter((r) => r.engine === 'security')
  const current = history[0]
  const series = revisions.map((rev) => history.find((r) => r.securityRevision === rev))
  const [, broken, fixed] = series
  const verified = broken && fixed && verifyRepair(broken, fixed)
  return (
    <div className="stack sec-lab">
      <section className="box pad">
        <div className="kicker">Disposable fixture · Business logic v1</div>
        <h2>Can the same checks catch a regression?</h2>
        <p>
          Run each revision to compare twelve rules. Accounts, payments and commit snapshots are
          synthetic. Only the built-in fixture is evaluated.
        </p>
        <div className="row wrap">
          {revisions.map((rev, i) => (
            <button
              className={
                'btn ' + (!series[i] && series.findIndex((r) => !r) === i ? 'primary' : '')
              }
              key={rev}
              disabled={busy}
              onClick={() => start(rev)}
            >
              <Play />
              {'Run ' + rev}
            </button>
          ))}
          {current && current.status !== 'running' && (
            <a className="btn end" href={proof(current)} download>
              <Download />
              Export latest proof
            </a>
          )}
        </div>
        <p role="status">
          {verified ? (
            <strong className="row">
              <ShieldCheck />
              Fixture correction verified · 12 matching checks
            </strong>
          ) : current ? (
            'Latest ' +
            short(current.id) +
            ' · ' +
            current.securityRevision +
            ' · ' +
            current.status +
            '. Compare a defective run with a later corrected run.'
          ) : (
            'Start with the healthy control. A blank cell means the check has no recorded result.'
          )}
        </p>
      </section>
      <div className="sec-columns">
        <section className="box sec-matrix" aria-label="Last result by revision">
          <div className="sec-line sec-head">
            <span>Control</span>
            {revisions.map((r) => (
              <span key={r}>{labels[r]}</span>
            ))}
          </div>
          {rules.map((item, i) => (
            <button
              className="sec-line"
              key={item.id}
              aria-pressed={i === id}
              onClick={() => select(i)}
            >
              <span>{item.title}</span>
              {series.map((run, j) => {
                const check = run?.events.find((e) => e.assertion === item.id)
                return (
                  <span key={j} className={'sec-' + check?.outcome}>
                    <span className="sec-sr">{labels[revisions[j]]} </span>
                    {check ? (check.outcome === 'ok' ? 'Pass' : 'Fail') : '—'}
                  </span>
                )
              })}
            </button>
          ))}
        </section>
        <section className="box pad sec-detail">
          <code>{rule.id}</code>
          <h2>{rule.title}</h2>
          <p>{rule.condition}</p>
          <div className="kicker">Expected</div>
          <p>{rule.expected}</p>
          {series.map((r, j) => {
            const i = r?.events.findIndex((e) => e.assertion === rule.id) ?? -1
            return r && i >= 0 ? (
              <button className="sec-observation" key={r.id} onClick={() => inspect(r, i)}>
                <small>
                  {labels[revisions[j]]} · {short(r.id)} · Event {i}
                </small>
                <span className={'sec-' + r.events[i].outcome}>
                  {r.events[i].message.split(' · Observed ')[1]} <ArrowUpRight size={14} />
                </span>
              </button>
            ) : null
          })}
          <div className="kicker">Risk · {rule.severity}</div>
          <p>{rule.risk}</p>
          <div className="kicker">Mitigation</div>
          <p>{rule.advice}</p>
          <div className="row wrap">
            {broken?.findings.length ? (
              <button
                className="btn"
                onClick={() =>
                  open('Failure DNA', broken, broken.findings.find((f) => f.id === rule.id)?.event)
                }
              >
                Failure DNA
              </button>
            ) : null}
            {fixed && broken && (
              <button className="btn" onClick={() => open('Compare runs', fixed)}>
                Compare runs
              </button>
            )}
            {current && (
              <button className="btn" onClick={() => open('Evidence map', current)}>
                Release gate
              </button>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
