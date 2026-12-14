import { useEffect, useRef, useState } from 'react'
import { ArrowRight, CheckCircle2, Cpu, Plug, ShieldCheck, Square, Terminal } from 'lucide-react'
import { api } from './common.tsx'
import record from '../../packages/model-adapters/evaluation.json'
import './modelhub.css'

type Inventory = {
  tags: { name: string; size: number }[]
  maxBytes: number
  question: string
  expected: string
}
type Result = { matched: boolean; intent: string; elapsedMs: number; outputTokens?: number }
const mebibytes = (bytes: number) => (bytes / 1048576).toFixed(1) + ' MiB'

function Evaluation() {
  const [task, choose] = useState('intent')
  const trials = record.cases.filter((c) => c.task === task)
  const constrained = trials.find((c) => c.constrained)!
  return (
    <section className="box pad">
      <div className="row between wrap">
        <div>
          <div className="kicker">Recorded CPU experiment · SmolLM2-135M-Instruct</div>
          <h2>Can a small model pick the right action?</h2>
        </div>
        <div className="row" role="group" aria-label="Experiment">
          {['intent', 'action'].map((t) => (
            <button className="btn" aria-pressed={task === t} key={t} onClick={() => choose(t)}>
              {t === 'intent' ? 'Intent' : 'Button choice'}
            </button>
          ))}
        </div>
      </div>
      <p>
        This one-thread ONNX run used only synthetic inputs. The model never controlled a browser.
        Results below are from the release experiment on Linux x64.
      </p>
      <div className="mh-score">
        {trials.map((c) => (
          <div key={String(c.constrained)}>
            <div className="row between wrap">
              <h3>{c.constrained ? 'Constrained JSON' : 'Free generation'}</h3>
              <code>{c.medianMs} ms median</code>
            </div>
            <div className="mh-trials" aria-hidden="true">
              {c.trials.map((t, i) => (
                <span
                  key={i}
                  className={t.choice === t.expected ? 'match' : t.valid ? 'mismatch' : ''}
                />
              ))}
            </div>
            <div className="row between wrap">
              <span>
                {c.valid}/{c.count} valid
              </span>
              <strong>
                {c.correct}/{c.count} correct
              </strong>
            </div>
          </div>
        ))}
      </div>
      <p>
        {task === 'intent'
          ? 'Constraining the format made the answers parseable. The model still misrouted several questions. ENSAY keeps deterministic rules enabled.'
          : 'The constrained model always chose A, even when neither button matched. ENSAY only executes the reviewed scenario.'}
      </p>
      <details>
        <summary>Inspect constrained outputs</summary>
        <ul>
          {constrained.trials.map((t, i) => (
            <li key={i}>
              <div>
                {'question' in t.input ? (
                  t.input.question
                ) : (
                  <>
                    {t.input.goal}
                    <small>
                      A · {t.input.A} &nbsp; B · {t.input.B}
                    </small>
                  </>
                )}
              </div>
              <code>
                Expected {t.expected} ·{' '}
                <span className={t.choice === t.expected ? 'green' : 'danger'}>
                  Returned {t.choice}
                </span>
              </code>
            </li>
          ))}
        </ul>
        <code>
          {mebibytes(record.peakRssBytes)} peak process RSS · {record.elapsedMs} ms total across all
          32 predictions
        </code>
      </details>
    </section>
  )
}

export default function ModelHub() {
  const [inventory, store] = useState<Inventory>()
  const [error, fail] = useState('')
  const [result, report] = useState<Result>()
  const [name, select] = useState('')
  const [busy, setBusy] = useState('')
  const request = useRef<AbortController | undefined>(undefined)
  useEffect(() => () => request.current?.abort(), [])
  const selected = inventory?.tags.find((t) => t.name === name)
  async function run(probe: boolean) {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setBusy(probe ? 'Testing one question…' : 'Checking local-only mode…')
    report(undefined)
    fail('')
    try {
      if (probe) report(await api<Result>('models/probe', 'POST', { tag: name }, controller.signal))
      else {
        store(undefined)
        const list = await api<Inventory>('models', 'POST', {}, controller.signal)
        store(list)
        select(list.tags.find((tag) => tag.size <= list.maxBytes)?.name || list.tags[0]?.name || '')
      }
    } catch (err) {
      fail(
        controller.signal.aborted
          ? 'Request cancelled.'
          : err instanceof Error
            ? err.message
            : 'Unable to check the local provider.',
      )
    } finally {
      request.current = undefined
      setBusy('')
    }
  }
  return (
    <div className="model-hub stack">
      <section className="box pad row wrap between">
        <div className="row">
          <ShieldCheck aria-hidden="true" className="mh-shield" />
          <div>
            <h2>Local rules</h2>
            <p>Findings and release decisions always come from recorded checks.</p>
          </div>
        </div>
        <span className="green row">
          <CheckCircle2 size={16} />
          Active
        </span>
      </section>
      <section className="box pad">
        <div className="row between wrap">
          <h2 className="row">
            <Cpu size={20} />
            Ollama
          </h2>
          <code>127.0.0.1:11434</code>
        </div>
        <p>
          Discover installed models on this machine. ENSAY requires Ollama to report cloud features
          disabled. No models are downloaded.
        </p>
        <div className="row wrap">
          <button className="btn" disabled={!!busy} onClick={() => void run(false)}>
            <Plug />
            Check connection
          </button>
          {busy && (
            <button className="btn" onClick={() => request.current?.abort()}>
              <Square />
              Cancel
            </button>
          )}
          <span className="muted" role="status">
            {busy || (inventory ? 'Connected · local only' : '')}
          </span>
        </div>
        {error && (
          <p className="danger" role="alert">
            {error}
          </p>
        )}
        {inventory &&
          (inventory.tags.length ? (
            <div className="mh-probe">
              <label>
                Installed local model
                <select
                  value={name}
                  disabled={!!busy}
                  onChange={(event) => {
                    select(event.target.value)
                    fail('')
                    report(undefined)
                  }}
                >
                  {inventory.tags.map((t) => (
                    <option key={t.name} value={t.name}>
                      {t.name} · {mebibytes(t.size)}
                    </option>
                  ))}
                </select>
              </label>
              <div>
                <h3>Intent check</h3>
                <p>
                  Only the fixed question and its classification instructions will be sent. No
                  project data is shared.
                </p>
                <div className="row wrap">
                  <span>“{inventory.question}”</span>
                  <ArrowRight size={15} />
                  <code>{inventory.expected}</code>
                </div>
                <p>
                  Requires 1 GiB available to ENSAY and a tag up to {mebibytes(inventory.maxBytes)}.
                  The model server may use more memory.
                </p>
                <button
                  className="btn primary"
                  disabled={!!busy || !selected || selected.size > inventory.maxBytes}
                  onClick={() => void run(true)}
                >
                  Test intent
                </button>
                {selected && selected.size > inventory.maxBytes && (
                  <p>This tag exceeds the dashboard test budget.</p>
                )}
                {result && (
                  <p role="status">
                    <strong className={result.matched ? 'green' : 'danger'}>
                      {result.matched ? 'Matched' : 'Mismatch'}
                    </strong>{' '}
                    · Received {result.intent} in {result.elapsedMs} ms
                    {result.outputTokens !== undefined && ' · ' + result.outputTokens + ' tokens'}.
                    One question cannot establish reliability.
                  </p>
                )}
              </div>
            </div>
          ) : (
            <p>No eligible installed local tags found.</p>
          ))}
        <details>
          <summary>Local setup and permissions</summary>
          <p>
            Use a trusted Ollama service with <code>OLLAMA_NO_CLOUD=1</code> configured before
            startup. Restart that service after changing the setting. Older versions without cloud
            status are rejected. Only test models whose terms and resource needs you have reviewed.
          </p>
          <p>
            Testing a tag leaves browser sessions unchanged. To route an unfamiliar question using a
            local model in the CLI, replace NAME:TAG with an eligible tag. Keep secrets out of
            questions.
          </p>
          <pre>
            <Terminal size={14} aria-hidden="true" /> npm run ask -- --ollama NAME:TAG "Is there a
            delta across builds?"
          </pre>
        </details>
      </section>
      <Evaluation />
    </div>
  )
}
