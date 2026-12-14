import React, { useState } from 'react'
import { createRoot } from 'react-dom/client'
import './style.css'
async function exchange(path: string, method = 'GET', data?: object) {
  const res = await fetch(path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: data ? JSON.stringify(data) : undefined,
  })
  if (!res.ok) throw Error('Session unavailable')
  return res.json()
}
function Daybook() {
  const [open, enter] = useState(location.pathname === '/desk')
  const [saved, set] = useState<string>()
  const [error, warn] = useState(false)
  const [busy, wait] = useState(false)
  async function step(task: () => Promise<void>) {
    wait(true)
    try {
      await task()
    } catch {
      warn(true)
    } finally {
      wait(false)
    }
  }
  async function session() {
    const { signedIn } = await exchange('/__ensay/session', 'POST', { alias: 'Alex Example' })
    if (signedIn) {
      history.pushState(null, '', '/desk')
      enter(true)
    }
  }
  async function save(edit: boolean) {
    const { title } = await exchange('/__ensay/notes', edit ? 'PATCH' : 'POST', {
      title: edit ? 'Coffee' : 'Book a train',
    })
    const config = await exchange('/api/config')
    // The original revision ignores updated titles after the API acknowledges them.
    if (!edit || config.sync) set(title)
  }
  return (
    <>
      <header>
        <strong>◩ Daybook</strong>
        <span>Local rehearsal</span>
      </header>
      <h1>{open ? 'Travel notes' : 'Your travel journal'}</h1>
      {error && (
        <p role="alert">
          Could not open the synthetic session. Use the disposable test environment.
        </p>
      )}
      {!open ? (
        <>
          <p>Try a fresh journal as Alex Example.</p>
          <button disabled={busy} data-testid="join" onClick={() => step(session)}>
            Open journal
          </button>
        </>
      ) : (
        <>
          {saved ? (
            <article>
              <h2 data-testid="note">{saved}</h2>
              <button disabled={busy} data-testid="edit" onClick={() => step(() => save(true))}>
                Rename to Coffee
              </button>{' '}
              <button
                disabled={busy}
                data-testid="remove"
                onClick={() =>
                  step(async () => {
                    await exchange('/__ensay/notes', 'DELETE')
                    set(undefined)
                  })
                }
              >
                Delete
              </button>
            </article>
          ) : (
            <>
              <p data-testid="empty">Your journal is empty</p>
              <button data-testid="create" disabled={busy} onClick={() => step(() => save(false))}>
                Add “Book a train”
              </button>
            </>
          )}
        </>
      )}
    </>
  )
}
createRoot(document.getElementById('app')!).render(<Daybook />)
