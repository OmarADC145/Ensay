import { useEffect, useRef, type ReactNode } from 'react'
import {
  X,
  CircleCheck,
  CircleX,
  LoaderCircle,
  CircleHelp,
  CircleStop,
  Activity,
  ShieldCheck,
  Monitor,
  Keyboard,
  Smartphone,
} from 'lucide-react'
import type { Run, Status } from '../../packages/protocol/index.ts'
export const short = (id: string) => '#' + id.slice(0, 7)
export const nameOf = (r: Run) =>
  r.securityRevision
    ? 'Security · ' + r.securityRevision
    : r.engine === 'load'
      ? 'Stock load test'
      : r.scenario.name
export const device = (r: Run) =>
  r.engine === 'security'
    ? ShieldCheck
    : r.engine === 'load'
      ? Activity
      : r.scenario.profile === 'Mobile'
        ? Smartphone
        : r.scenario.profile === 'Keyboard'
          ? Keyboard
          : Monitor
export const seconds = (ms: number) => (ms / 1000).toFixed(2) + 's'
export const timestamp = (ms: number) =>
  new Date(ms).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
export function ago(ms: number) {
  const sec = Math.max(0, Math.floor((Date.now() - ms) / 1000))
  return sec < 60
    ? 'Just now'
    : sec < 3600
      ? Math.floor(sec / 60) + 'm ago'
      : sec < 86400
        ? Math.floor(sec / 3600) + 'h ago'
        : timestamp(ms)
}
export const quantile = (values: number[], p: number) =>
  [...values].sort((a, b) => a - b)[Math.max(0, Math.ceil(values.length * p) - 1)]
export const sampleQuantile = (r: Run, p: number) =>
  quantile(
    r.samples.map((s) => s.latency),
    p,
  )
export const shot = (id: string) => '/api/shots/' + id
export const proof = (r: Run) => '/api/runs/' + r.id + '/proof'
export function StatusPill({ status }: { status: Status }) {
  const Icon = {
    failed: CircleX,
    passed: CircleCheck,
    running: LoaderCircle,
    cancelled: CircleStop,
    inconclusive: CircleHelp,
  }[status]
  return (
    <span className={'pill ' + status}>
      <Icon size={13} />
      {status}
    </span>
  )
}
export function Modal({
  title,
  onClose,
  children,
}: {
  title: string
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dlg = ref.current!
    dlg.showModal()
    return () => dlg.close()
  }, [])
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="modalbody">
        <div className="row between">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={onClose}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>
}
export async function api<T>(
  path: string,
  method = 'GET',
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const timeout =
    path === 'ai/prepare'
      ? 185000
      : path === 'ai/explain' || path === 'ai/test'
        ? 30000
        : path === 'connect/inspect'
          ? 35000
          : 12000
  const result = await fetch('/api/' + path, {
    method,
    headers: {
      'X-Ensay': '1',
      ...(method === 'GET' ? {} : { 'Content-Type': 'application/json' }),
    },
    body: JSON.stringify(body),
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(timeout)])
      : AbortSignal.timeout(timeout),
  })
  const data = await result.json()
  if (!result.ok) throw new Error(data.error || 'Could not complete request')
  return data as T
}
