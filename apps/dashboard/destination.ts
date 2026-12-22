import { useState } from 'react'
import type { PageReport, WebsiteMode } from '../../packages/protocol/connect.ts'
import type { Pace } from '../../packages/protocol/swarm.ts'

export interface Destination {
  kind: 'web' | 'archive' | 'demo' | 'local'
  url: string
  mode: WebsiteMode
  pace: Pace
  file?: File
  report?: PageReport
  history: PageReport[]
  remember: boolean
}

function address(input: string) {
  try {
    const url = new URL(input.includes('://') ? input : 'https://' + input)
    if (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      !url.port &&
      !url.search &&
      !url.hash &&
      url.hostname.includes('.')
    )
      return url
  } catch {
    /* Incomplete input */
  }
}

function initial(id: string, local: boolean): Destination {
  const fallback: Destination = {
    kind: local ? 'local' : 'web',
    url: '',
    pace: 'auto',
    mode: 'page',
    remember: false,
    history: [],
  }
  try {
    const { kind, site, mode, pace } = JSON.parse(localStorage.getItem(id) || '{}')
    if (kind === 'archive' || kind === 'web' || (kind === 'demo' && !local)) fallback.kind = kind
    if (pace === 'eco' || pace === 'off') fallback.pace = pace
    if (mode === 'links' || mode === 'json') fallback.mode = mode
    if (kind === 'web' && typeof site === 'string' && address(site)?.origin === site) {
      fallback.url = site
      fallback.remember = true
    }
  } catch {
    /* Private storage may be unavailable. */
  }
  return fallback
}

// Only the chosen mode and an expressly remembered root origin survive restarts.
// Never retain credentials, paths, files, or the reports themselves in web storage.
export function useDestination(project: string, local: boolean) {
  const [sessions, save] = useState<Record<string, Destination>>({})
  const [request, send] = useState('')
  const id = 'ensay:destination:' + project
  const target = sessions[id] ?? initial(id, local)
  function change(patch: Partial<Destination>) {
    const next = { ...target, ...patch }
    const { kind, pace, mode, remember, url } = next
    const root = remember && kind === 'web' && next.report && address(url)
    try {
      localStorage.setItem(
        id,
        JSON.stringify({
          kind,
          pace,
          mode,
          site: root && root.pathname === '/' ? root.origin : undefined,
        }),
      )
    } catch {
      /* Session only */
    }
    save((prev) => ({ ...prev, [id]: next }))
  }
  function forget() {
    localStorage.removeItem(id)
    save((prev) => {
      const next = { ...prev }
      delete next[id]
      return next
    })
  }
  const label =
    target.kind === 'archive'
      ? target.file?.name || 'Choose ZIP'
      : target.kind === 'demo'
        ? 'Orbit demo'
        : target.kind === 'local'
          ? 'Connected app'
          : address(target.url)?.hostname || 'Choose website'
  return {
    target,
    change,
    forget,
    label,
    request: request === id,
    run: () => send(id),
    consume: () => send(''),
  }
}
export type Connection = ReturnType<typeof useDestination>

export function reviewCount(r: PageReport) {
  if (r.theme) return r.theme.entries.filter((e) => !e.present).length
  return (
    (r.issues?.length ?? 0) +
    (r.links?.filter((l) => l.status === 404 || l.status === 410).length ?? 0) +
    (r.layout?.filter((l) => l.overflow > 0).length ?? 0) +
    (r.swarm?.agents.flatMap((a) => a.checks).filter((c) => c.value > 0).length ?? 0)
  )
}
