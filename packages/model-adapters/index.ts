import { compareConditions } from '../protocol/compare.ts'
import type { Run } from '../protocol/index.ts'

export type Explanation = { answer: string; events: number[] }
export const intents = ['summary', 'why', 'fix', 'replay', 'compare', 'timing', 'help'] as const
export type Intent = (typeof intents)[number]

/** The adapter may select a view. It cannot change a finding or supply evidence. */
export interface IntentAdapter {
  readonly version: 1
  classify(
    question: string,
    signal: AbortSignal,
  ): Promise<{
    intent: Intent
    elapsedMs: number
    outputTokens?: number
  }>
}

export function intentFor(question: string): Intent {
  const q = question
    .normalize('NFD')
    .replace(/\p{Mark}/gu, '')
    .toLowerCase()
  if (/compar|chang|differ|between|regress|version|cambi|difer/.test(q)) return 'compare'
  if (/reprod|replay|repeat|run again|rerun|repet|reintentar/.test(q)) return 'replay'
  if (/fix|priori|repair|resolv|mitig|next|do first|recommend|correg|arregl|solucion/.test(q))
    return 'fix'
  if (/latenc|p50|p95|p99|slow|perf|timing|duration|degrad|tard|lent|rendim/.test(q))
    return 'timing'
  if (/why|error|fail|cause|evidence|problem|por que|fall|evidenc|causa/.test(q)) return 'why'
  if (!q.trim() || /status|summary|summari|what happened|overview|result|resum|estado/.test(q))
    return 'summary'
  return 'help'
}

export function explain(run: Run, question: string, previous?: Run): Explanation {
  return answerFor(run, intentFor(question), previous)
}

function compare(run: Run, previous: Run | undefined): string {
  if (!previous || previous.id === run.id || previous.projectId !== run.projectId)
    return 'Select another run from this project for a comparison.'

  const changes = compareConditions(previous, run)
  const status = `Previous → selected: ${previous.status} → ${run.status}. Findings: ${previous.findings.length} → ${run.findings.length}.`
  const variant =
    run.engine === 'local' && previous.engine === 'local'
      ? run.target?.revision !== previous.target?.revision
        ? ' The recorded app revision changed.'
        : ''
      : previous.fixed === run.fixed || run.engine === 'load' || previous.engine !== 'journey'
        ? ''
        : ` Lab switched to ${run.fixed ? 'patched' : 'original'}.`
  if (changes.length)
    return `${status}${variant} Conditions differ (${changes.join(', ')}). Treat the runs separately.`
  const complete = [previous, run].every((r) => r.status === 'passed' || r.status === 'failed')
  if (!complete)
    return `${status}${variant} Both runs must finish with a verdict to compare results.`
  const disappeared = previous.findings.filter((f) => !run.findings.some((g) => g.id === f.id))
  const detail = disappeared.length ? ` No longer observed: ${disappeared[0].title}.` : ''
  return `${status}${variant}${detail} Matching recorded conditions. One pair cannot establish causation.`
}

function timing(run: Run) {
  const values = run.samples.map((s) => s.latency).sort((a, b) => a - b)
  const good = run.samples.filter((s) => s.ok).length
  const local = run.engine === 'local'
  if (!values.length) return 'No latency samples were recorded. Percentiles are unavailable.'
  const p = (n: number) => values[Math.ceil((n * values.length) / 100) - 1].toFixed(1)
  return `${good}/${values.length} successful ${local ? 'local GET requests' : 'local probes'}. All attempts, nearest rank: p50 ${p(50)} ms, p95 ${p(95)} ms, p99 ${p(99)} ms. ${local ? 'These measure the local application responses.' : 'These measure the lab endpoint.'} They cannot explain a slowdown on their own.`
}

const severity = { high: 3, medium: 2, low: 1 }

export function answerFor(run: Run, intent: Intent, previous?: Run): Explanation {
  const { events, scenario } = run
  const top = [...run.findings].sort(
    (a, b) => severity[b.severity] - severity[a.severity] || a.event - b.event,
  )[0]
  const errors = events.flatMap((e, i) => (e.outcome === 'error' ? [i] : []))
  const lastCheck = events.findLastIndex((e) => e.kind === 'check')
  const refs = [...new Set([top?.event, ...errors, lastCheck, events.length - 1])]
    .filter((i): i is number => i !== undefined && !!events[i])
    .slice(0, 4)
  const result = (answer: string, events = refs) => ({ answer, events })
  if (intent === 'help')
    return result(
      'Ask about the result, evidence, what to fix, replay, latency or changes since a previous run.',
      [],
    )
  if (intent === 'compare') return result(compare(run, previous))
  if (intent === 'timing') {
    const probes = events.flatMap((event, index) =>
      (event.kind === 'network' &&
        (run.engine === 'local' || event.message.startsWith('GET /api/stock'))) ||
      (event.kind === 'system' && event.message.includes('stock probes'))
        ? [index]
        : [],
    )
    return result(timing(run), probes.slice(0, 4))
  }
  if (intent === 'replay') {
    if (run.securityRevision)
      return result(
        'Repeat the ' +
          run.securityRevision +
          ' controls in Security lab. Compare security.v1 checks on the corrected fixture. No connected app is tested.',
      )
    if (run.engine === 'local' && run.flow) {
      return result(
        `Start the same authorized application revision and verify the ownership marker. Repeat the ${run.flow.profile} flow of ${run.flow.nodes.length} nodes with seed ${run.flow.seed}. Compare the recorded assertions. A revision label alone cannot restore app state.`,
      )
    }
    const variant = run.fixed ? 'patched' : 'original'
    const how =
      run.engine === 'load'
        ? 'the local load test'
        : `the ${variant} lab, ${scenario.profile}, ${scenario.network}, with ${scenario.steps.length} steps`
    return result(
      `Replay this run to repeat ${how} (seed ${scenario.seed}). Compare the recorded events. Timing may vary.`,
    )
  }
  const verdict = `Run ${run.status}.`
  const caveat =
    run.status === 'running'
      ? ' Results are provisional.'
      : run.status === 'cancelled' || run.status === 'inconclusive'
        ? ' There is no complete verdict.'
        : ''
  const status = verdict + caveat
  if (top) {
    const heading = `${status} ${top.title} (${top.severity}).`
    if (intent === 'fix') return result(`${heading} ${top.advice} Repeat the scenario to verify.`)
    return result(`${heading} ${top.detail}`)
  }
  if (errors.length)
    return result(
      `${status} First recorded error: ${events[errors[0]].message}. No cause was verified.`,
    )
  if (run.engine === 'load') return result(`${status} ${timing(run)}`)
  if (run.status === 'passed')
    return result(
      `${status} No findings were recorded within the tested scenario. Other paths remain unverified.`,
    )
  return result(
    `${status} No finding was recorded. Inspect the latest event before drawing conclusions.`,
  )
}
