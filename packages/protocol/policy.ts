import { rules, securityTrace } from './security.ts'
import { z } from 'zod'
import { flowSchema, scenarioSchema, type Run } from './index.ts'
import { compareConditions, localChecksComplete, sameFlow, verifyRepair } from './compare.ts'

const assertion = z.string().regex(/^[a-z][a-z0-9._-]{1,95}$/)
const severity = ['low', 'medium', 'high'] as const
const visualCheck = z.strictObject({
  assertion,
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
})

export const policySchema = z
  .strictObject({
    version: z.literal(1),
    engine: z.enum(['journey', 'local', 'load', 'security']),
    scenario: z.discriminatedUnion('version', [scenarioSchema, flowSchema]).optional(),
    assertions: z
      .array(assertion)
      .min(1)
      .max(32)
      .refine((ids) => new Set(ids).size === ids.length)
      .optional(),
    minSamples: z.int().min(1).max(2048).optional(),
    maxP95Ms: z.number().positive().optional(),
    maxDurationMs: z.number().positive().optional(),
    blockAt: z.enum(severity).optional(),
    requireAccessibility: z.boolean().optional(),
    requireSecurity: z.boolean().optional(),
    requireRepair: z.boolean().optional(),
    visual: z
      .array(visualCheck)
      .min(1)
      .max(16)
      .refine((items) => new Set(items.map((v) => v.assertion)).size === items.length)
      .optional(),
  })
  .superRefine((policy, ctx) => {
    const unsupported = (key: string) =>
      ctx.addIssue({ code: 'custom', path: [key], message: 'Unsupported for selected engine' })
    if (policy.scenario && policy.scenario.version !== (policy.engine === 'local' ? 2 : 1))
      unsupported('scenario')
    if (policy.engine === 'security') {
      for (const key of ['minSamples', 'maxP95Ms', 'visual', 'requireAccessibility'] as const)
        if (policy[key]) unsupported(key)
    }
    if (policy.requireSecurity && policy.engine !== 'security' && policy.engine !== 'journey')
      unsupported('requireSecurity')
    if (policy.engine === 'load') {
      for (const key of [
        'scenario',
        'assertions',
        'visual',
        'requireAccessibility',
        'requireRepair',
      ] as const)
        if (policy[key]) unsupported(key)
    }
  })

export type Policy = z.infer<typeof policySchema>
type Decision = 'allowed' | 'blocked' | 'inconclusive'
interface Condition {
  rule: string
  decision: Decision
  expected: number | string
  observed: number | string | null
  events?: number[]
}

export function sampleP95(run: Run) {
  const samples = run.samples.map((s) => s.latency).sort((a, b) => a - b)
  return samples[Math.ceil(samples.length * 0.95) - 1] ?? null
}

// Non-checkout journeys can also be gated. Require the declared actions, their
// screenshot-backed checks and the passive response checks in execution order.
function journeyComplete(run: Run) {
  const trace = run.events.filter(
    (e) =>
      e.kind === 'action' ||
      e.kind === 'check' ||
      (e.kind === 'network' && e.step === 'submit' && e.httpStatus !== undefined),
  )
  let i = 0
  for (const step of run.scenario.steps) {
    const action = trace[i++]
    if (action?.kind !== 'action' || action.step !== step) return false
    if (step === 'visit' || step === 'reload') {
      const policy = trace[i++]
      if (policy?.assertion !== 'orbit.v1.policy' || policy.outcome !== 'ok') return false
    }
    if (step === 'submit') {
      const order = trace[i++]
      if (order?.httpStatus !== 201 || order.outcome !== 'ok') return false
    }
    const check = trace[i++]
    if (
      !check?.shot ||
      check.step !== step ||
      check.assertion !== 'orbit.v1.' + step ||
      check.outcome !== 'ok'
    )
      return false
  }
  if (run.scenario.accessibility) {
    const audit = trace[i++]
    if (audit?.assertion !== 'orbit.v1.accessibility' || audit.outcome !== 'ok') return false
  }
  return !!run.browser && i === trace.length
}

function complete(run: Run) {
  if (run.engine === 'security') return run.status === 'passed' && securityTrace(run)
  if (!run.environment) return false
  if (run.engine === 'local') return localChecksComplete(run)
  if (run.engine === 'journey') return journeyComplete(run)
  return run.events.some((e) => e.kind === 'network' && e.outcome === 'ok')
}

function matchesScenario(run: Run, expected: NonNullable<Policy['scenario']>) {
  if (expected.version === 2) return sameFlow(expected, run.flow)
  return JSON.stringify(expected) === JSON.stringify(scenarioSchema.parse(run.scenario))
}

// Run inputs come from the completed run reader. A policy can strengthen the
// basic gate, but cannot waive a failed run, high finding or failed measurement.
export function evaluatePolicy(run: Run, input: Policy, baseline?: Run) {
  const policy = policySchema.parse(input)
  const conditions: Condition[] = []
  function record(
    rule: string,
    decision: Decision,
    expected: string | number,
    observed: Condition['observed'],
    events?: number[],
  ) {
    conditions.push({ rule, decision, expected, observed, events })
  }
  function result() {
    const decision: Decision = conditions.some((c) => c.decision === 'blocked')
      ? 'blocked'
      : conditions.some((c) => c.decision === 'inconclusive')
        ? 'inconclusive'
        : 'allowed'
    return {
      version: policy.version,
      runId: run.id,
      baselineId: baseline?.id,
      decision,
      conditions,
    }
  }

  const engineMatches = run.engine === policy.engine
  record('engine', engineMatches ? 'allowed' : 'inconclusive', policy.engine, run.engine)
  if (!engineMatches) return result()
  if (policy.scenario) {
    const matched = matchesScenario(run, policy.scenario)
    record(
      'scenario',
      matched ? 'allowed' : 'inconclusive',
      'exact match',
      matched ? 'matched' : 'different',
    )
    if (!matched) return result()
  }
  record(
    'status',
    run.status === 'passed' ? 'allowed' : run.status === 'failed' ? 'blocked' : 'inconclusive',
    'passed',
    run.status,
  )
  if (run.status !== 'passed' && run.status !== 'failed') return result()
  const covered = complete(run)
  record(
    'coverage',
    covered ? 'allowed' : 'inconclusive',
    'complete passing trace',
    covered ? 'complete' : 'missing or unpassed checks',
  )
  const checks = run.events.flatMap((event, i) => (event.kind === 'check' ? [i] : []))
  const errors = checks.filter((i) => run.events[i].outcome === 'error')
  record('failedChecks', errors.length ? 'blocked' : 'allowed', 0, errors.length, errors)
  function noFindings(rule: string, findings: Run['findings'], expected: string | number = 0) {
    record(
      rule,
      findings.length ? 'blocked' : 'allowed',
      expected,
      findings.length,
      findings.map((f) => f.event),
    )
  }
  const threshold = policy.blockAt ?? 'high'
  noFindings(
    'findings',
    run.findings.filter((f) => severity.indexOf(f.severity) >= severity.indexOf(threshold)),
    'none at or above ' + threshold,
  )

  const required = new Set(policy.assertions)
  if (policy.requireAccessibility) {
    required.add(run.engine === 'local' ? 'local.v2.accessibility' : 'orbit.v1.accessibility')
    noFindings(
      'accessibilityFindings',
      run.findings.filter((f) => f.engine === 'Accessibility'),
    )
  }
  if (policy.requireSecurity) {
    if (run.engine === 'security') for (const rule of rules) required.add(rule.id)
    else required.add('orbit.v1.policy')
    noFindings(
      'securityFindings',
      run.findings.filter((f) => f.engine === 'Security'),
    )
  }
  for (const id of required) {
    const matches = checks.filter((i) => run.events[i].assertion === id)
    const failed = matches.some((i) => run.events[i].outcome === 'error')
    const passed = matches.length && matches.every((i) => run.events[i].outcome === 'ok')
    record(
      'assertion.' + id,
      failed ? 'blocked' : passed ? 'allowed' : 'inconclusive',
      'all occurrences ok',
      failed ? 'error' : passed ? 'ok' : matches.length ? 'informational' : 'missing',
      matches,
    )
  }

  if (run.engine !== 'security') {
    const min = policy.minSamples ?? 1
    const count = run.samples.length
    const failures = run.samples.filter((s) => !s.ok).length
    record('minSamples', count >= min ? 'allowed' : 'inconclusive', min, count)
    record('failedSamples', failures ? 'blocked' : count ? 'allowed' : 'inconclusive', 0, failures)
    if (policy.maxP95Ms !== undefined) {
      const p95 = sampleP95(run)
      record(
        'maxP95Ms',
        p95 === null || count < min
          ? 'inconclusive'
          : p95 > policy.maxP95Ms
            ? 'blocked'
            : 'allowed',
        policy.maxP95Ms,
        p95,
      )
    }
  }
  if (policy.maxDurationMs !== undefined)
    record(
      'maxDurationMs',
      run.duration > policy.maxDurationMs ? 'blocked' : 'allowed',
      policy.maxDurationMs,
      run.duration,
    )

  for (const { assertion, sha256 } of policy.visual ?? []) {
    const matches = checks.filter((i) => run.events[i].assertion === assertion)
    const digest = matches.length === 1 ? run.events[matches[0]].shot : undefined
    record(
      'visual.' + assertion,
      !digest ? 'inconclusive' : digest === sha256 ? 'allowed' : 'blocked',
      sha256,
      digest ?? null,
      matches,
    )
  }
  if (policy.requireRepair) {
    const differences = baseline && compareConditions(baseline, run)
    if (
      !baseline ||
      differences?.length ||
      ['running', 'inconclusive', 'cancelled'].includes(baseline.status)
    )
      record(
        'repair',
        'inconclusive',
        'comparable failed baseline',
        differences?.join(', ') || baseline?.status || null,
      )
    else {
      const verified = verifyRepair(baseline, run)
      record(
        'repair',
        verified ? 'allowed' : 'blocked',
        'verified',
        verified ? 'verified' : 'unverified',
      )
    }
  }
  return result()
}
