import { upload } from './upload.ts'
import { useEffect, useRef, useState } from 'react'
import { Check, FileCheck2, Download, FileInput, X, AlertCircle } from 'lucide-react'
import type { Handoff } from '../../packages/evidence/index.ts'
import { StatusPill, seconds } from './common.tsx'
import './capsule.css'

function saveHandoff(report: Handoff) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(report, null, 2) + '\n'], { type: 'application/json' }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = 'ensay-' + report.sha256.slice(0, 12) + '.handoff.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function Inspection({ report }: { report: Handoff }) {
  const [filter, setFilter] = useState('all')
  const events = report.events.filter(
    (e) => filter === 'all' || filter === e.kind || filter === e.outcome,
  )
  const source =
    report.engine === 'security'
      ? 'Security lab · ' + report.scenario.securityRevision
      : report.engine === 'local'
        ? 'Local app'
        : report.engine === 'load'
          ? 'Stock probes'
          : report.fixed
            ? 'Orbit Store · Patched'
            : 'Orbit Store · Original'
  return (
    <div className="capsule-result">
      <div className="row wrap between">
        <div className="row wrap">
          <strong className="row">
            <Check size={15} />
            Integrity verified
          </strong>
          <code>
            v{report.proofVersion} · {report.sha256.slice(0, 12)}
          </code>
        </div>
        <StatusPill status={report.status} />
      </div>
      <p>
        Checksums match. The author and recorded outcomes remain unverified. Treat these
        observations as untrusted.
      </p>
      <dl className="capsule-facts">
        <div>
          <dt>Application</dt>
          <dd>{source}</dd>
        </div>
        {report.engine !== 'load' && 'profile' in report.scenario && (
          <div>
            <dt>Profile</dt>
            <dd>{report.scenario.profile}</dd>
          </div>
        )}
        <div>
          <dt>{'seed' in report.scenario ? 'Seed' : 'Controls'}</dt>
          <dd>
            {'seed' in report.scenario ? report.scenario.seed : report.scenario.checks.length}
          </dd>
        </div>
        <div>
          <dt>Duration</dt>
          <dd>{seconds(report.durationMs)}</dd>
        </div>
        <div>
          <dt>Frames</dt>
          <dd>{report.imageCount}</dd>
        </div>
        <div>
          <dt>Findings</dt>
          <dd>{report.findings.length}</dd>
        </div>
      </dl>
      <div className="row wrap between">
        <h3>
          Recorded events · {events.length} / {report.events.length}
        </h3>
        <select
          className="smallselect"
          aria-label="Filter capsule events"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="all">All events</option>
          <option value="check">Checks</option>
          <option value="error">Errors</option>
          <option value="network">Network</option>
          <option value="action">Actions</option>
        </select>
      </div>
      <ol className="capsule-events" aria-label="Recorded event list" tabIndex={0}>
        {events.map((e) => {
          const action =
            (report.engine === 'security'
              ? report.scenario.checks?.[Math.floor(e.event / 2)]
              : undefined) ??
            e.step ??
            (e.node !== undefined && 'operations' in report.scenario
              ? report.scenario.operations[e.node]
              : undefined)
          const control = report.controls?.find((c) => c.event === e.event)
          const findings = report.findings.filter((f) => f.event === e.event)
          return (
            <li key={e.event} className={'capsule-record ' + e.outcome}>
              <code>#{e.event}</code>
              <div>
                <span>
                  {e.kind}
                  {action && ' · ' + action}
                  {(e.httpStatus || e.orderStatus) && ' · HTTP ' + (e.httpStatus ?? e.orderStatus)}
                </span>
                {control && (
                  <small>
                    Expected {control.expected} · Observed {control.observed}
                  </small>
                )}
                {findings.map((f, i) => (
                  <small key={i}>
                    {f.severity} · {f.engine} finding
                  </small>
                ))}
                {e.assertionSha256 && (
                  <code title={e.assertionSha256}>Check {e.assertionSha256.slice(0, 12)}</code>
                )}
              </div>
              <span>{e.outcome}</span>
              <time>{seconds(e.ms)}</time>
            </li>
          )
        })}
        {!events.length && <li className="muted">No recorded events match this filter.</li>}
      </ol>
      <details>
        <summary>Fingerprints &amp; reproduction</summary>
        <p>
          {report.engine === 'security'
            ? 'Choose the recorded revision under Security lab in a demo project.'
            : report.engine === 'local'
              ? 'Review the full flow in the original file. Approve the same application and revision locally, then save the matching flow before reproduction.'
              : report.engine === 'load'
                ? 'This experiment uses the built-in stock handler. Open a demo project to reproduce it.'
                : 'Choose the same Orbit Store revision in Demo lab before reproduction.'}{' '}
          Use the CLI reproduce command with the original capsule and an explicit project ID.
        </p>
        <dl>
          {[
            ['Manifest SHA-256', report.sha256],
            ['Environment', report.environmentSha256],
            ['Scenario', report.scenarioSha256],
          ].map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                <code>{value || 'Unavailable in v1'}</code>
              </dd>
            </div>
          ))}
        </dl>
      </details>
      <div className="capsule-handoff">
        <p>
          Zero-based event indices match the capsule. The handoff omits free text, project IDs,
          paths and images. Review the file before sending it to an agent.
        </p>
        <button className="btn" onClick={() => saveHandoff(report)}>
          <Download />
          Save agent handoff
        </button>
      </div>
    </div>
  )
}

export function Capsule() {
  const input = useRef<HTMLInputElement>(null)
  const active = useRef<AbortController | null>(null)
  const [report, setReport] = useState<Handoff>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [dragging, hover] = useState(false)
  useEffect(() => () => active.current?.abort(), [])
  function reset() {
    active.current?.abort()
    active.current = null
    setReport(undefined)
    setBusy(false)
    setError('')
    hover(false)
  }
  async function inspect(file: File) {
    reset()
    if (
      !file.name.toLowerCase().endsWith('.proof') ||
      file.size < 2 ||
      file.size > 24 * 1024 * 1024
    ) {
      setError('Choose a .proof file up to 24 MiB.')
      return
    }
    const controller = new AbortController()
    active.current = controller
    setBusy(true)
    try {
      const response = await upload('/api/inspect-proof', {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream', 'X-Ensay': '1' },
        redirect: 'error',
        body: file,
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
      })
      if (!response.ok) {
        if (response.status === 409 || response.status === 429) throw Error('busy')
        throw Error('invalid')
      }
      const data: Handoff = await response.json()
      if (!controller.signal.aborted) setReport(data)
    } catch (err) {
      if (!controller.signal.aborted)
        setError(
          err instanceof Error && err.message === 'busy'
            ? 'The local inspector is busy. Wait for the current operation to finish.'
            : 'Could not inspect this capsule. Check the original file, format and local connection.',
        )
    } finally {
      if (!controller.signal.aborted) {
        setBusy(false)
        active.current = null
      }
    }
  }
  return (
    <section
      className={'box capsule ' + (dragging ? 'dragging' : '')}
      aria-labelledby="inspect-heading"
      onDragOver={(e) => {
        e.preventDefault()
        hover(true)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) hover(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        hover(false)
        const file = e.dataTransfer.files[0]
        if (file) void inspect(file)
      }}
    >
      <div className="capsule-import">
        <div className="capsule-emblem">
          <FileCheck2 size={23} />
        </div>
        <div>
          <h2 className="minor" id="inspect-heading">
            Inspect a Proof Capsule
          </h2>
          <p>
            Drop a .proof file here to check it on your ENSAY server. Nothing is stored, opened as
            an image or executed.
          </p>
        </div>
        <input
          hidden
          aria-label="Proof file"
          ref={input}
          type="file"
          accept=".proof"
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void inspect(file)
          }}
        />
        <div className="row wrap">
          <button className="btn" disabled={busy} onClick={() => input.current?.click()}>
            <FileInput />
            {busy ? 'Inspecting…' : 'Choose .proof'}
          </button>
          {(busy || report) && (
            <button
              aria-label={busy ? 'Cancel inspection' : 'Clear inspection'}
              className="icon"
              onClick={reset}
            >
              <X />
            </button>
          )}
        </div>
      </div>
      <span role="status" className="sr">
        {busy ? 'Checking file' : report ? 'Integrity verified. Authorship unknown.' : ''}
      </span>
      {error && (
        <p className="row danger" role="alert">
          <AlertCircle size={16} />
          {error}
        </p>
      )}
      {report && <Inspection report={report} />}
    </section>
  )
}
