import { securityTrace } from './security.ts'
import { labels, flowSchema, type Flow, type Run, type RunEvent } from './index.ts'

// Only compare validated values. Parsing also normalizes property order, so two
// equivalent scenarios imported from different editors remain comparable.
export function sameFlow(a?: Flow, b?: Flow) {
  const x = flowSchema.safeParse(a)
  const y = flowSchema.safeParse(b)
  return x.success && y.success && JSON.stringify(x.data) === JSON.stringify(y.data)
}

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
  if (a.browser !== b.browser || (a.engine !== 'load' && a.engine !== 'security' && !a.browser))
    mismatches.push('browser')
  for (const key of ['platform', 'arch', 'node', 'runner', 'lowResource', 'commit'] as const) {
    if (a.environment?.[key] !== b.environment?.[key]) mismatches.push(key)
  }
  if (a.environment?.team?.slots !== b.environment?.team?.slots) mismatches.push('agent scheduling')
  if (a.engine === 'local' && b.engine === 'local') {
    if (!a.target || !b.target || a.target.port !== b.target.port) mismatches.push('local target')
    if (a.target?.screenshots !== b.target?.screenshots) mismatches.push('capture consent')
    if ((a.target?.scope ?? 'interact') !== (b.target?.scope ?? 'interact'))
      mismatches.push('permissions')
    if (!sameFlow(a.flow, b.flow)) mismatches.push('flow')
    if (!a.environment || !b.environment) mismatches.push('missing environment')
  }
  return mismatches
}

// The v1 reader recognizes the original wording only on legacy runs. v2
// assertions are immutable identifiers, independent of the displayed copy.
function orbitKey(event: RunEvent, legacy: boolean) {
  if (!legacy) return event.assertion
  if (event.shot) return 'orbit.v1.' + event.step
  if (event.message.startsWith('axe-core · ')) return 'orbit.v1.accessibility'
  return event.step + ':' + event.message
}

function completeJourney(run: Run) {
  const { events, scenario, fixed } = run
  const legacy = !run.environment
  const actions = events.flatMap((e, i) => (e.kind === 'action' ? [i] : []))
  const checks = events.flatMap((e, i) => (e.kind === 'check' && e.shot ? [i] : []))
  if (checks.length !== scenario.steps.length || actions.length !== checks.length) return false
  const audits = events.filter(
    (e) => e.kind === 'check' && orbitKey(e, legacy) === 'orbit.v1.accessibility',
  )
  if (audits.length !== Number(scenario.accessibility)) return false
  const orders = events.flatMap((e, i) =>
    e.kind === 'network' &&
    (legacy
      ? e.message.startsWith('POST /api/orders')
      : e.step === 'submit' && e.httpStatus !== undefined)
      ? [i]
      : [],
  )
  if (orders.length !== 1) return false
  const order = events[orders[0]]
  const code = fixed ? 201 : 422
  if (
    order.step !== 'submit' ||
    order.outcome !== (fixed ? 'ok' : 'error') ||
    (legacy ? order.message !== 'POST /api/orders → ' + code : order.httpStatus !== code)
  )
    return false
  return checks.every((index, i) => {
    const start = actions[i]
    const event = events[index]
    const step = scenario.steps[i]
    if (
      event.step !== step ||
      events[start].step !== step ||
      start >= index ||
      start <= (checks[i - 1] ?? -1) ||
      orbitKey(event, legacy) !== 'orbit.v1.' + step
    )
      return false
    if (step === 'submit' && !(start < orders[0] && orders[0] < index)) return false
    if (
      !legacy &&
      (step === 'visit' || step === 'reload') &&
      !events
        .slice(start, index)
        .some((e) => e.kind === 'check' && e.assertion === 'orbit.v1.policy' && e.outcome === 'ok')
    )
      return false
    if (!fixed && step === 'submit')
      return (
        event.outcome === 'error' &&
        (!legacy || event.message === labels.submit + ' · HTTP 422 · expected 201') &&
        run.findings.some(
          (f) => f.engine === 'Integrity' && f.id === 'checkout-contract' && f.event === index,
        )
      )
    if (!fixed && step === 'confirm')
      return (
        event.outcome === 'error' &&
        (!legacy || event.message === labels.confirm + ' · receipt missing')
      )
    return event.outcome === 'ok' && (!legacy || event.message === labels[step])
  })
}

function canPair(a: Run, b: Run) {
  return (
    a.id !== b.id &&
    a.started < b.started &&
    a.status === 'failed' &&
    b.status === 'passed' &&
    !b.findings.length &&
    !compareConditions(a, b).length
  )
}

export function checkoutVerified(a: Run, b: Run) {
  if (a.engine !== 'journey' || a.fixed || !b.fixed || !canPair(a, b)) return false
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
    after.every(
      (e, i) =>
        e.outcome === 'ok' && orbitKey(e, !b.environment) === orbitKey(before[i], !a.environment),
    ) &&
    completeJourney(a) &&
    completeJourney(b)
  )
}

// Verify that a trace follows the program. Only an explicit ifVisible node
// can skip actions. A failed run must stop at the checked failing operation.
function localTrace(run: Run, failed: boolean) {
  if (!run.flow || !run.target || !run.environment || !run.browser) return
  const { nodes, accessibility } = run.flow
  const trace = run.events.flatMap((event, i) =>
    event.kind === 'check' || event.kind === 'action' ? [{ event, i }] : [],
  )
  const path: string[] = []
  let remaining = run.flow.actionBudget ?? 20
  let pc = 0,
    row = 0
  while (pc < nodes.length) {
    const node = nodes[pc]
    remaining -= node.op === 'click' ? node.repeat : 1
    if (remaining < 0) return
    const action = trace[row++]
    const check = trace[row++]
    const id = 'local.v2.' + node.id
    if (
      action?.event.kind !== 'action' ||
      action.event.node !== node.id ||
      check?.event.kind !== 'check' ||
      check.event.node !== node.id ||
      check.event.assertion !== id
    )
      return
    if (run.environment.runner === '2.1' && check.event.outcome !== 'error') {
      const d = check.event.decision
      if (node.op === 'ifVisible') {
        if (!d || !['skip', 'take'].includes(d)) return
        const next = nodes[pc + (d === 'skip' ? node.skip : 0) + 1]
        if (trace[row]?.event.node !== next?.id) return
      }
      if (node.op === 'choose' && d !== 'primary' && d !== 'alternative') return
      if (node.op === 'response') {
        const ref = check.event.sourceEvent
        if (ref === undefined || ref >= check.i) return
        const e = run.events[ref]
        if (
          e?.kind !== 'network' ||
          e.endpoint !== node.id ||
          e.outcome !== 'ok' ||
          e.method !== node.method ||
          e.httpStatus !== node.status
        )
          return
      }
      if (
        (node.op === 'visit' || node.op === 'reload') &&
        !run.events
          .slice(action.i + 1, check.i)
          .some(
            (e) =>
              e.node === node.id &&
              e.kind === 'network' &&
              e.method === 'GET' &&
              e.resource === 'document' &&
              e.outcome === 'ok' &&
              e.httpStatus !== undefined &&
              e.httpStatus >= 200 &&
              e.httpStatus < 300,
          )
      )
        return
    }
    path.push(id + (check.event.decision ? '/' + check.event.decision : ''))
    if (check.event.outcome === 'error') {
      // The baseline must contain the finding pointing to this exact assertion.
      if (
        !failed ||
        row !== trace.length ||
        run.findings.length !== 1 ||
        run.findings[0].id !== id ||
        run.findings[0].event !== check.i
      )
        return
      return path
    }
    if (node.op === 'ifVisible') {
      if (check.event.outcome !== 'info') return
      if (trace[row]?.event.node === nodes[pc + node.skip + 1]?.id) pc += node.skip
    } else if (check.event.outcome !== 'ok') return
    pc++
  }
  if (failed) return
  if (accessibility) {
    const audit = trace[row++]?.event
    if (
      audit?.kind !== 'check' ||
      audit.assertion !== 'local.v2.accessibility' ||
      audit.outcome !== 'ok'
    )
      return
  }
  if (row === trace.length) return path
}

export function localChecksComplete(run: Run) {
  return (
    run.engine === 'local' &&
    run.status === 'passed' &&
    flowSchema.safeParse(run.flow).success &&
    !!localTrace(run, false)
  )
}

export function verifyRepair(a: Run, b: Run): boolean {
  if (a.engine === 'security')
    return (
      canPair(a, b) &&
      a.securityRevision === 'defective' &&
      b.securityRevision === 'corrected' &&
      securityTrace(a) &&
      securityTrace(b)
    )
  if (a.engine !== 'local') return checkoutVerified(a, b)
  if (!canPair(a, b) || a.target?.revision === b.target?.revision) return false
  const before = localTrace(a, true)
  const after = localTrace(b, false)
  return !!before && !!after && before.every((key, i) => key === after[i])
}

export function compareRuns(a: Run, b: Run) {
  const diff = compareConditions(a, b)
  const ids = (run: Run) => run.findings.map((f) => f.id)
  const only = (x: string[], y: string[]) => [...new Set(x.filter((id) => !y.includes(id)))]
  const statuses = (run: Run) =>
    run.events.flatMap((e) => (e.httpStatus === undefined ? [] : [e.httpStatus]))
  const assertions = (run: Run) =>
    run.events.flatMap((e, index) =>
      e.kind === 'check' && e.assertion
        ? [{ id: e.assertion, outcome: e.outcome, index, ms: e.ms }]
        : [],
    )
  return {
    baseline: a.id,
    candidate: b.id,
    conditionsDiffer: diff,
    repairVerified: verifyRepair(a, b),
    baselineOnly: only(ids(a), ids(b)),
    candidateOnly: only(ids(b), ids(a)),
    durationDeltaMs: b.duration - a.duration,
    httpStatus: { baseline: statuses(a), candidate: statuses(b) },
    checks: { baseline: assertions(a), candidate: assertions(b) },
  }
}
