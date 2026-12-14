import { labels, type Run, type RunEvent, type Step } from '../../packages/protocol/index.ts'

export function compareConditions(a: Run, b: Run): string[] {
  const x = a.scenario
  const y = b.scenario
  const mismatches: string[] = []
  if (a.version !== b.version || x.version !== y.version) mismatches.push('schema')
  if (a.projectId !== b.projectId) mismatches.push('project')
  if (a.engine !== b.engine) mismatches.push('engine')
  if (x.name !== y.name) mismatches.push('scenario name')
  if (x.steps.join() !== y.steps.join()) mismatches.push('steps')
  if (x.profile !== y.profile) mismatches.push('profile')
  if (x.network !== y.network) mismatches.push('network')
  if (x.seed !== y.seed) mismatches.push('seed')
  if (x.accessibility !== y.accessibility) mismatches.push('accessibility settings')
  if (a.browser !== b.browser || (a.engine === 'journey' && !a.browser)) mismatches.push('browser')
  return mismatches
}

export function findBaseline(runs: Run[], b: Run) {
  const options = runs
    .filter((a) => a.id !== b.id && a.projectId === b.projectId)
    .sort((a, b) => b.started - a.started)
  const previous = options.filter((a) => a.started < b.started)
  const matched = previous.filter((a) => !compareConditions(a, b).length)
  return (
    matched.find((a) => checkoutVerified(a, b)) ??
    matched.find((a) => a.fixed !== b.fixed) ??
    matched[0] ??
    previous.find((a) => a.engine === b.engine) ??
    previous[0] ??
    options.at(-1)
  )
}

export function frames(run: Run) {
  const count = new Map<Step, number>()
  return run.events.flatMap((event, index) => {
    const { step, shot } = event
    if (event.kind !== 'check' || !shot || !step) return []
    const n = (count.get(step) ?? 0) + 1
    count.set(step, n)
    return [{ event, index, step, shot, key: step + '-' + n }]
  })
}

export function pairedFrames(a: Run, b: Run) {
  const candidate = frames(b)
  return frames(a).flatMap((before) => {
    const after = candidate.find((s) => s.key === before.key)
    return after ? [{ before, after }] : []
  })
}

// A version-specific evidence oracle for the Orbit Store runner. Any new or missing
// check fails closed until the producer and this check signature agree again.
function checkKey(e: RunEvent) {
  if (e.shot) return 'frame:' + e.step
  if (e.message.startsWith('axe-core · ')) return 'axe:' + e.step
  return e.step + ':' + e.message
}

function completeJourney(run: Run) {
  const { events, scenario } = run
  const actions = events.filter((e) => e.kind === 'action')
  const checks = frames(run)
  if (checks.length !== scenario.steps.length || actions.length !== checks.length) return false
  if (
    events.filter((e) => e.kind === 'check' && e.message.startsWith('axe-core · ')).length !==
    Number(scenario.accessibility)
  )
    return false
  const orders = events.filter(
    (e) => e.kind === 'network' && e.message.startsWith('POST /api/orders'),
  )
  if (orders.length !== 1) return false
  const [order] = orders
  const fixed = run.fixed
  if (
    order.step !== 'submit' ||
    order.outcome !== (fixed ? 'ok' : 'error') ||
    order.message !== 'POST /api/orders → ' + (fixed ? '201' : '422')
  )
    return false
  return checks.every(({ event, step, index }, i) => {
    const start = events.indexOf(actions[i])
    if (
      scenario.steps[i] !== step ||
      actions[i].step !== step ||
      start >= index ||
      start <= (checks[i - 1]?.index ?? -1)
    )
      return false
    if (step === 'submit' && !(start < events.indexOf(order) && events.indexOf(order) < index))
      return false
    if (!fixed && step === 'submit') {
      return (
        event.outcome === 'error' &&
        event.message === labels.submit + ' · HTTP 422 · expected 201' &&
        run.findings.some(
          (f) => f.engine === 'Integrity' && f.id === 'checkout-contract' && f.event === index,
        )
      )
    }
    if (!fixed && step === 'confirm')
      return event.outcome === 'error' && event.message === labels.confirm + ' · receipt missing'
    return event.outcome === 'ok' && event.message === labels[step]
  })
}

export function checkoutVerified(a: Run, b: Run) {
  if (
    a.id === b.id ||
    a.started >= b.started ||
    a.engine !== 'journey' ||
    a.fixed ||
    !b.fixed ||
    a.status !== 'failed' ||
    b.status !== 'passed' ||
    b.findings.length ||
    compareConditions(a, b).length
  )
    return false
  const path = b.scenario.steps
  if (
    path.at(-2) !== 'submit' ||
    path.at(-1) !== 'confirm' ||
    path.indexOf('submit') !== path.length - 2
  )
    return false
  const before = a.events.filter((e) => e.kind === 'check')
  const after = b.events.filter((e) => e.kind === 'check')
  return (
    before.length === after.length &&
    after.every((e, i) => e.outcome === 'ok' && checkKey(e) === checkKey(before[i])) &&
    completeJourney(a) &&
    completeJourney(b)
  )
}
