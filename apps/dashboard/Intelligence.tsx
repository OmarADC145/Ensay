import { useEffect, useRef, useState } from 'react'
import { Sparkles, ShieldCheck, ArrowUpRight } from 'lucide-react'
import type { Provider } from '../../packages/model-adapters/inference.ts'
import type { Target, Observation } from '../../packages/model-adapters/guidance.ts'
import { api, Modal } from './common.tsx'
import './Intelligence.css'

type State = {
  provider: Provider
  model: string
  secure: boolean
  hasKey: boolean
  local: boolean
  bundled: boolean
  downloaded: number
  total: number
}
type Preview = Observation & { provider: Provider; input: string[]; consent: string; model: string }
type Answer = Observation & { model: string; elapsed: number; hypothesis: string; next: string }
const post = <T,>(op: string, value: object = {}, signal?: AbortSignal) =>
  api<T>('ai/' + op, 'POST', value, signal)
const label = navigator.language.startsWith('es') ? 'Explicar con IA' : 'Explain with AI'
const costs = 'OpenAI may charge your account for each request. Check your plan and limits.'
const info =
  'MiniLM runs on your CPU. It matches a measured observation to a reviewed explanation. It cannot take actions or change results.'

export function AISettings({ ready }: { ready?: () => void }) {
  const [state, set] = useState<State>()
  const [busy, load] = useState('')
  const [error, warn] = useState('')
  const [note, show] = useState('')
  const secret = useRef<HTMLInputElement>(null)
  const task = useRef<AbortController | null>(null)
  useEffect(() => {
    const ctrl = new AbortController()
    post<State>('status', {}, ctrl.signal)
      .then(set)
      .catch(() => {
        if (!ctrl.signal.aborted) warn('Unable to read AI preferences.')
      })
    return () => {
      ctrl.abort()
      task.current?.abort()
    }
  }, [])
  useEffect(() => {
    if (busy !== 'prepare') return
    const timer = setInterval(() => {
      void post<State>('status')
        .then((v) => {
          if (task.current) set((old) => (old ? { ...old, downloaded: v.downloaded } : old))
        })
        .catch(() => {})
    }, 400)
    return () => clearInterval(timer)
  }, [busy])
  async function request(op: string, body: object = {}) {
    if (task.current) return
    const ctrl = (task.current = new AbortController())
    warn('')
    load(op)
    show('')
    try {
      if (op === 'test') {
        const v = await post<{ elapsed: number; model: string }>(op, {}, ctrl.signal)
        show('Received a model vector from ' + v.model + ' in ' + v.elapsed + ' ms.')
      } else {
        const v = await post<State>(op, body, ctrl.signal)
        set(v)
        if (op === 'prepare') show('Model files verified. Ready offline.')
      }
    } catch (e) {
      warn(ctrl.signal.aborted ? 'Cancelled. You can retry.' : (e as Error).message)
    } finally {
      task.current = null
      load('')
    }
  }
  function choose(provider: Provider) {
    if (secret.current) secret.current.value = ''
    void request('save', { provider })
  }
  return (
    <section className="ens-ai" aria-label="AI settings">
      <h3 className="row">
        <Sparkles size={16} /> ENSAY Intelligence
      </h3>
      {state && (
        <>
          <div className="row wrap ai-modes">
            <button
              className="btn"
              type="button"
              disabled={!!busy}
              aria-pressed={state.provider === 'local'}
              onClick={() => choose('local')}
            >
              Local
            </button>
            <button
              className="btn"
              type="button"
              disabled={!!busy}
              aria-pressed={state.provider !== 'local'}
              onClick={() => choose('openai')}
            >
              API
            </button>
          </div>
          {state.provider === 'local' ? (
            <>
              <strong>MiniLM · 135 MB free disk recommended</strong>
              <p>{info} Allow 512 MiB available RAM. No account or GPU needed.</p>
              <p>
                {state.local
                  ? 'Installed on this device.'
                  : state.bundled
                    ? 'Included with this installer. Copy'
                    : 'Download from Hugging Face ·'}{' '}
                {(state.total / 1048576).toFixed(1)} MiB · Apache 2.0.
              </p>
              {busy === 'prepare' && (
                <progress
                  aria-label="Model preparation"
                  max={state.total}
                  value={state.downloaded}
                />
              )}
              <div className="row wrap">
                <button
                  type="button"
                  className="btn"
                  disabled={!!busy}
                  onClick={() => request('prepare')}
                >
                  {state.local ? 'Reinstall model' : 'Prepare model'}
                </button>
                {state.local && ready && (
                  <button className="btn primary" type="button" onClick={ready} disabled={!!busy}>
                    Explain now
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <label>
                API provider
                <select
                  disabled={!!busy}
                  value={state.provider}
                  onChange={(e) => choose(e.target.value as Provider)}
                >
                  <option value="openai">OpenAI · text-embedding-3-small</option>
                  <option value="llama">Local llama.cpp · ensay-minilm</option>
                </select>
              </label>
              <p>
                {state.provider === 'openai'
                  ? costs
                  : 'For an existing local llama.cpp embedding service. Use its own local key only. Never use an OpenAI key here.'}
              </p>
              <p>
                {state.secure
                  ? 'Saved in Windows Credential Manager.'
                  : 'Session only. The key is cleared when ENSAY stops.'}{' '}
                Disconnect removes the stored key. Revoke the grant separately with your provider.
              </p>
              <label>
                API key
                <input
                  ref={secret}
                  disabled={!!busy}
                  type="password"
                  maxLength={512}
                  autoComplete="off"
                  placeholder={state.hasKey ? 'Key saved' : 'Enter your own key'}
                />
              </label>
              <div className="row wrap">
                <button
                  className="btn"
                  disabled={!!busy}
                  type="button"
                  onClick={() => {
                    const key = secret.current!.value.trim()
                    secret.current!.value = ''
                    if (!key) {
                      warn('Enter the API key first.')
                      return
                    }
                    if (state.provider === 'llama' && key.startsWith('sk-')) {
                      warn('Use only your separate local server key.')
                      return
                    }
                    void request('save', { provider: state.provider, key })
                  }}
                >
                  Save key
                </button>
                {state.hasKey && (
                  <button
                    type="button"
                    className="btn"
                    disabled={!!busy}
                    onClick={() => request('save', { provider: state.provider, forget: true })}
                  >
                    Disconnect API
                  </button>
                )}
              </div>
              {state.hasKey && (
                <>
                  <p>
                    The connection test sends only “ENSAY connection test” for inference.{' '}
                    {state.provider === 'openai' ? 'Provider charges may apply.' : ''}
                  </p>
                  <button
                    type="button"
                    className="btn"
                    disabled={!!busy}
                    onClick={() => request('test')}
                  >
                    Test API connection
                  </button>
                  {ready && (
                    <button type="button" className="btn" disabled={!!busy} onClick={ready}>
                      Review evidence
                    </button>
                  )}
                </>
              )}
            </>
          )}
        </>
      )}
      {busy && (
        <button type="button" className="btn" onClick={() => task.current?.abort()}>
          Cancel
        </button>
      )}
      <span role="status">{busy ? 'Working…' : note}</span>
      {error && (
        <p role="alert" className="danger">
          {error}
        </p>
      )}
    </section>
  )
}

function ExplainDialog({
  target,
  jump,
  close,
}: {
  target: Target
  jump: () => void
  close: () => void
}) {
  const [preview, review] = useState<Preview>()
  const [answer, display] = useState<Answer>()
  const [error, warn] = useState('')
  const [busy, load] = useState(false)
  const [configure, configureNow] = useState(false)
  const task = useRef<AbortController | null>(null)
  async function launch(consent?: string) {
    if (task.current) return
    const ctrl = (task.current = new AbortController())
    load(true)
    warn('')
    configureNow(false)
    review(undefined)
    try {
      if (!consent) {
        const v = await post<Preview>('preview', { target }, ctrl.signal)
        const s = await post<State>('status', {}, ctrl.signal)
        if (s.provider === 'local' ? !s.local : !s.hasKey) {
          configureNow(true)
          return
        }
        if (v.provider !== 'local') {
          review(v)
          return
        }
        consent = v.consent
      }
      display(await post<Answer>('explain', { target, consent }, ctrl.signal))
    } catch (e) {
      if (!ctrl.signal.aborted) warn((e as Error).message)
    } finally {
      if (task.current === ctrl) {
        task.current = null
        load(false)
      }
    }
  }
  useEffect(() => {
    void launch()
    return () => {
      task.current?.abort()
      task.current = null
    }
  }, [])
  return (
    <Modal title="ENSAY Intelligence" onClose={close}>
      <div className="ens-ai">
        {busy && <p role="status">Matching the recorded evidence…</p>}
        {configure && <AISettings ready={() => void launch()} />}
        {preview && (
          <>
            <h3>Review before sending</h3>
            <p>
              {preview.provider === 'openai' ? costs : 'Send to your local llama.cpp service only.'}
            </p>
            <strong>{preview.model}</strong>
            <p>
              Only the following observation and the listed reference sentences will be embedded. No
              page text, addresses, screenshots or logs.
            </p>
            <blockquote>{preview.fact}</blockquote>
            <details>
              <summary>View all reference sentences</summary>
              <ol>
                {preview.input.slice(1).map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ol>
            </details>
            <button type="button" className="btn primary" onClick={() => launch(preview.consent)}>
              Send approved evidence
            </button>
          </>
        )}
        {answer && (
          <>
            <div className="kicker">Observed</div>
            <h3>{answer.fact}</h3>
            <button
              type="button"
              className="btn"
              onClick={() => {
                close()
                jump()
              }}
            >
              {answer.ref}
              <ArrowUpRight size={14} />
            </button>
            <div className="kicker">Possible explanation</div>
            <p>{answer.hypothesis} This observation alone cannot establish the cause.</p>
            <div className="kicker">Check next</div>
            <p>{answer.next}</p>
            <small className="row">
              <ShieldCheck size={15} />
              AI match · {answer.model} · {answer.elapsed} ms
            </small>
            <p>The model ranked reviewed guidance. The original verdict stays independent.</p>
          </>
        )}
        {error && (
          <>
            <p role="alert" className="danger">
              {error}
            </p>
            <button
              className="btn"
              type="button"
              onClick={() => {
                warn('')
                configureNow(true)
              }}
            >
              AI settings
            </button>
          </>
        )}
        {busy && (
          <button type="button" className="btn" onClick={close}>
            Cancel
          </button>
        )}
      </div>
    </Modal>
  )
}
export function Explain({ target, jump }: { target: Target; jump?: () => void }) {
  const [opened, set] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  return (
    <>
      <button type="button" ref={button} className="btn ai-explain" onClick={() => set(true)}>
        <Sparkles size={15} />
        {label}
      </button>
      {opened && (
        <ExplainDialog
          target={target}
          jump={
            jump ??
            (() => {
              button.current?.closest('details')?.setAttribute('open', '')
              button.current?.focus()
              button.current?.scrollIntoView({ block: 'center' })
            })
          }
          close={() => set(false)}
        />
      )}
    </>
  )
}
