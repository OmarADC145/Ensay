import { ownsLab } from '../../apps/demo/index.ts'
import { scenarioSchema, type Engine, type EngineContext } from '../protocol/index.ts'
import { measure } from './probes.ts'

async function journey(ctx: EngineContext) {
  const { run, signal, emit } = ctx
  const [{ chromium }, { navigate }] = await Promise.all([
    import('playwright'),
    import('./browser.ts'),
  ])
  signal.throwIfAborted()
  const browser = await chromium
    .launch({ executablePath: process.env.ENSAY_CHROMIUM, chromiumSandbox: true, timeout: 10_000 })
    .catch(() => {
      emit({
        ms: 0,
        kind: 'system',
        outcome: 'error',
        message:
          'Cannot launch sandboxed Chromium. Run npm run browser and check Chromium system requirements.',
      })
      return null
    })
  if (!browser) return false
  const close = () => {
    void browser.close().catch(() => {})
  }
  signal.addEventListener('abort', close, { once: true })
  try {
    signal.throwIfAborted()
    run.browser = 'Chromium ' + browser.version()
    await navigate(browser, ctx)
    return true
  } finally {
    signal.removeEventListener('abort', close)
    await browser.close()
  }
}

export const execute: Engine = async (ctx) => {
  const { signal, run, emit, lab } = ctx
  if (signal.aborted) return 'cancelled'
  // Only the stock probe and checkout navigate Orbit. App runs revalidate their
  // own marker before loading a browser. Policy controls use in-memory fixtures.
  const requiresLab = run.engine !== 'local' && run.engine !== 'security'
  if ((requiresLab && !ownsLab(lab)) || !scenarioSchema.safeParse(run.scenario).success) {
    emit({
      ms: 0,
      kind: 'system',
      message: 'Only validated scenarios on an active built-in demo are permitted.',
      outcome: 'error',
    })
    return 'inconclusive'
  }
  if (run.engine === 'local') {
    const { localJourney } = await import('./local.ts')
    return localJourney(ctx)
  }
  if (run.target || run.flow) return 'inconclusive'
  if (run.engine === 'security') return (await import('./security.ts')).runSecurity(ctx)
  const stop = new AbortController()
  const scoped = { ...ctx, signal: AbortSignal.any([signal, stop.signal]) }
  const probes = measure(scoped).catch(() => {
    if (!scoped.signal.aborted)
      emit({
        ms: 0,
        kind: 'system',
        outcome: 'error',
        message: 'The local stock probe worker stopped unexpectedly.',
      })
    return false
  })
  try {
    if (run.engine === 'journey' && !(await journey(scoped))) return 'inconclusive'
    if (!(await probes)) return signal.aborted ? 'cancelled' : 'inconclusive'
    if (signal.aborted) return 'cancelled'
    return run.findings.length ? 'failed' : 'passed'
  } catch {
    if (signal.aborted) return 'cancelled'
    emit({
      ms: 0,
      kind: 'system',
      message: 'Could not finish the lab run. Check the last recorded event, browser and fixture.',
      outcome: 'error',
    })
    return 'inconclusive'
  } finally {
    stop.abort()
    await probes
  }
}
