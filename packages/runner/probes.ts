import { availableParallelism } from 'node:os'
import { setTimeout as sleep } from 'node:timers/promises'
import type { EngineContext } from '../protocol/index.ts'
import { ownsLab } from '../../apps/demo/index.ts'

async function stock(ctx: EngineContext, index: number) {
  const { lab, run, signal } = ctx
  if (!ownsLab(lab)) throw new Error('Lab closed')
  const start = performance.now()
  let ok = false
  try {
    const response = await fetch(`${lab}/api/stock?seed=${run.scenario.seed}&i=${index}`, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(1500)]),
      redirect: 'error',
    })
    ok = response.status === 200 && (await response.text()) === '{"available":true}'
  } catch {
    signal.throwIfAborted()
  }
  ctx.sample({ ms: 0, latency: Math.round((performance.now() - start) * 10) / 10, ok })
  return ok
}

export async function measure(ctx: EngineContext) {
  const { run, signal, emit } = ctx
  const load = run.engine === 'load'
  const users = load
    ? Math.min(
        run.environment?.lowResource ? 1 : 4,
        availableParallelism(),
        process.availableMemory() < 512 * 1024 ** 2 ? 1 : 4,
      )
    : 1
  const count = load ? 24 * users : 48
  emit({
    ms: 0,
    kind: 'system',
    message: `${users} virtual user${users > 1 ? 's' : ''} · ${count} stock probes · seeded demo latency`,
    outcome: 'info',
  })
  let failures = 0
  let completed = 0
  const start = performance.now()
  const workers = await Promise.allSettled(
    Array.from({ length: users }, async (_, user) => {
      for (let i = user; i < count; i += users) {
        signal.throwIfAborted()
        if (failures >= 4 || performance.now() - start > 8000) break
        if (!(await stock(ctx, i))) failures++
        completed++
        if (completed < count && !load) await sleep(62, undefined, { signal })
      }
    }),
  )
  signal.throwIfAborted()
  if (workers.some((w) => w.status === 'rejected')) throw new Error('Probe worker failed')
  const duration = Math.round(performance.now() - start)
  const success = failures === 0 && completed === count
  emit({
    ms: 0,
    kind: 'network',
    message: `GET /api/stock · ${completed - failures}/${count} successful · ${failures} errors · ${((completed * 1000) / Math.max(1, duration)).toFixed(1)} req/s`,
    duration,
    outcome: success ? 'ok' : 'error',
  })
  if (!success)
    ctx.finding({
      id: 'stock-probes',
      engine: 'Network',
      severity: 'medium',
      event: run.events.length - 1,
      title: 'Stock probe budget missed',
      detail: 'One or more stock requests failed or did not complete before the stop limit.',
      advice: 'Check local machine load and repeat under equivalent conditions.',
    })
  return success
}
