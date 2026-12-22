import { upload } from './upload.ts'
import { useEffect, useRef, useState } from 'react'
import { api } from './common.tsx'
interface Release {
  version: string
  notes: string
  digest: string
}
interface State {
  version: string
  staged?: Release
  busy: boolean
  receiving: boolean
  received: number
  expected: number
}
export function Updates() {
  const [state, show] = useState<State>()
  const [pending, set] = useState('')
  const [problem, warn] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const task = useRef<AbortController | null>(null)
  useEffect(() => {
    let active = true
    let timer: ReturnType<typeof setTimeout>
    async function read() {
      try {
        const status = await api<State>('update/status', 'POST', {})
        if (!active) return
        show(status)
        timer = setTimeout(read, status.receiving ? 500 : 2000)
      } catch {
        if (active) warn('Cannot read update status. Reopen Settings to retry.')
      }
    }
    void read()
    return () => {
      active = false
      clearTimeout(timer)
      task.current?.abort()
    }
  }, [])
  async function run(op: 'stage' | 'download' | 'apply', blob?: File) {
    if (task.current) return
    const controller = (task.current = new AbortController())
    set(op)
    warn('')
    try {
      if (blob && blob.size > 700 * 1024 * 1024) throw Error('Choose a file under 700 MiB.')
      const response = await upload('/api/update/' + op, {
        method: 'POST',
        headers: {
          'X-Ensay': '1',
          'Content-Type': blob ? 'application/octet-stream' : 'application/json',
        },
        body: blob ?? JSON.stringify(op === 'apply' ? { digest: state?.staged?.digest } : {}),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(305000)]),
      })
      const value = await response.json()
      if (!response.ok) throw Error(value.error || 'Update failed. Retry.')
      if (op === 'apply') {
        set('restart')
        return
      }
      show((old) => old && { ...old, staged: value, receiving: false })
    } catch (e) {
      warn(
        controller.signal.aborted
          ? 'Cancelled. Choose a file or retry the download.'
          : (e as Error).message,
      )
    } finally {
      task.current = null
      set((v) => (v === 'restart' ? v : ''))
    }
  }
  const waiting = !!pending || state?.receiving
  return (
    <details className="ai-detail">
      <summary>Updates {state?.staged ? ' · ' + state.staged.version + ' available' : ''}</summary>
      <section className="ens-ai">
        <strong>Installed · {state?.version ?? 'Checking…'}</strong>
        <p>
          Choose a signed installer for private review. The optional public check downloads the
          latest installer from GitHub (up to 700 MiB). No token is sent.
        </p>
        <div className="row wrap">
          <input
            hidden
            ref={file}
            aria-label="Signed installer"
            type="file"
            accept=".exe"
            onChange={(e) => {
              const v = e.target.files?.[0]
              e.target.value = ''
              if (v) void run('stage', v)
            }}
          />
          <button
            className="btn"
            disabled={!state || state.busy || waiting}
            onClick={() => file.current?.click()}
          >
            Choose installer
          </button>
          <button
            className="btn"
            disabled={!state || state.busy || waiting}
            onClick={() => run('download')}
          >
            Check &amp; download
          </button>
        </div>
        {state?.busy && (
          <p role="status">Finish your current inspection or AI request before updating.</p>
        )}
        {waiting ? (
          <>
            <p role="status">
              {pending === 'restart'
                ? 'Backing up data and restarting…'
                : pending === 'apply'
                  ? 'Checking signature…'
                  : 'Downloading and verifying…'}
            </p>
            {pending !== 'restart' && pending !== 'apply' && (
              <>
                <progress
                  aria-label="Update transfer"
                  max={state?.expected || undefined}
                  value={state?.expected ? state.received : undefined}
                />
                <button
                  className="btn"
                  onClick={() => {
                    task.current?.abort()
                    void api('update/cancel', 'POST', {}).catch(() => {})
                  }}
                >
                  Cancel
                </button>
              </>
            )}
          </>
        ) : (
          state?.staged && (
            <>
              <h3>Verified package · {state.staged.version}</h3>
              <p>{state.staged.notes}</p>
              <p>
                Your local data will be backed up. Save any temporary page report first. Allow space
                for the new build and a copy of your data.
              </p>
              <button className="btn primary" disabled={state.busy} onClick={() => run('apply')}>
                Update and restart
              </button>
            </>
          )
        )}
        {problem && (
          <p role="alert" className="danger">
            {problem}
          </p>
        )}
      </section>
    </details>
  )
}
