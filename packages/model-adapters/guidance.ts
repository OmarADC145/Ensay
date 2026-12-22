import { describe, nextStep, profiles } from '../protocol/swarm.ts'
import type { Run } from '../protocol/index.ts'
import type { PageReport } from '../protocol/connect.ts'
import { rules } from '../protocol/security.ts'
import { z } from 'zod'

// Only normalized, server-observed facts enter retrieval. Page text, domains, paths,
// selectors, credentials and imported strings are deliberately absent.
export const targetSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('run'), run: z.uuid(), index: z.int().min(0).max(511) }),
  z.strictObject({
    kind: z.literal('page'),
    report: z.uuid(),
    group: z.enum(['layout', 'issues', 'links', 'swarm']),
    index: z.int().min(0).max(99),
  }),
])
export type Target = z.infer<typeof targetSchema>
export interface Observation {
  fact: string
  ref: string
  event?: number
  topic: string
  next?: string
}
const topics = [
  [
    'order',
    'Checkout order request rejected with validation status 422',
    'A field required by the order service may be missing.',
    'Compare the submitted product field with the required sku in the demo. Repeat the same checkout and confirm the receipt.',
  ],
  [
    'offline',
    'Offline network interruption during checkout',
    'The simulated interruption may have prevented the order from reaching the service.',
    'Repeat the same revision online and check whether a confirmation appears.',
  ],
  [
    'overflow',
    'Content exceeds the screen width and causes horizontal overflow',
    'A fixed width or long unbroken label may push content beyond the screen.',
    'At the recorded width, check wide containers and word wrapping. Compare the same width after changing one rule.',
  ],
  [
    'link',
    'Broken link to a missing page, HTTP 404 or 410',
    'The target may have moved or may handle HEAD differently from GET.',
    'Confirm the public destination in a browser. Correct the link if needed and sample it again.',
  ],
  [
    'language',
    'HTML document language missing or invalid',
    'Screen readers may use the wrong pronunciation.',
    'Check the lang attribute on the root html element against the page language and repeat the rule.',
  ],
  [
    'image',
    'Image without alternative text for screen readers',
    'A screen reader may skip information in the image.',
    'Describe meaningful images and give purely decorative images empty alt text. Recheck the same image.',
  ],
  [
    'name',
    'Missing accessible name on an interactive button, link or input',
    'A control may be announced without its purpose.',
    'Inspect the accessible name and associated label. Repeat with keyboard and screen reader.',
  ],
  [
    'structure',
    'Page heading, document title or accessibility structure issue',
    'The document outline may make navigation harder.',
    'Review the title, heading levels and accessible relationships. Repeat the same accessibility check.',
  ],
  [
    'script',
    'JavaScript runtime error in the browser',
    'An unhandled exception may have interrupted the interaction.',
    'Start at the last successful action and reproduce in a disposable build with the browser console open.',
  ],
  [
    'network',
    'Service response failed or exceeded the network budget',
    'A slow or unavailable dependency could delay the task.',
    'Match the response to the preceding action. Repeat with the same workload and check service availability.',
  ],
  [
    'task',
    'User task stopped at a failed functional step or assertion',
    'The expected interface state may not have appeared before the action limit.',
    'Inspect the preceding action and the expected state. Repeat with the same test data.',
  ],
  [
    'policy',
    'Synthetic security control returned an unexpected result',
    'The disposable fixture may be missing a policy check.',
    'Compare this check with its healthy control, then run the corrected fixture.',
  ],
  [
    'tap',
    'Small tap targets on mobile controls under 24 px',
    'Closely spaced small controls may be harder to activate on a phone.',
    nextStep.tap,
  ],
  [
    'focus',
    'Keyboard Tab stops outside the visible area',
    'Focus may move to controls that a keyboard user cannot see.',
    nextStep.focus,
  ],
  [
    'clip',
    'Text blocks clipped with larger text',
    'A fixed height or width may hide enlarged text.',
    nextStep.clip,
  ],
] as const

function axeFact(id: string, count?: number) {
  const map: Record<string, [string, string]> = {
    'html-has-lang': ['language', 'Missing document language on the HTML root'],
    'html-lang-valid': ['language', 'Invalid HTML language declaration'],
    'image-alt': ['image', 'Image without alternative text'],
    'button-name': ['name', 'Button missing an accessible name'],
    'link-name': ['name', 'Link missing an accessible name'],
    label: ['name', 'Form input without an accessible label'],
    'page-has-heading-one': ['structure', 'Missing main page heading'],
    'heading-order': ['structure', 'Heading order violation'],
    'document-title': ['structure', 'Missing document title'],
    'duplicate-id-aria': ['structure', 'Duplicate identifier in accessibility relationships'],
  }
  const item = Object.hasOwn(map, id) ? map[id] : undefined
  if (!item) return
  return {
    topic: item[0],
    fact: item[1] + (count === undefined ? '' : ' · ' + count + ' affected'),
  }
}
export function observe(target: Target, runs: Run[], report?: PageReport): Observation | undefined {
  if (target.kind === 'page') {
    if (!report || report.inspectionId !== target.report || report.limited || report.json) return
    const ref = target.group + '[' + target.index + ']'
    if (target.group === 'swarm') {
      const item = report.swarm?.agents.flatMap((a) =>
        a.checks.map((check) => ({ agent: a.agent, check })),
      )[target.index]
      if (item && item.check.value > 0 && item.check.sample > 0) {
        const { agent, check } = item
        return {
          topic: check.test,
          fact:
            (check.test === 'tap'
              ? 'Small mobile tap targets · '
              : check.test === 'focus'
                ? 'Keyboard · '
                : '') + describe(check),
          ref: ref + ' · ' + profiles[agent].name,
        }
      }
    }
    if (target.group === 'issues') {
      const row = report.issues?.[target.index]
      const known = row?.nodes && axeFact(row.id, row.nodes)
      if (known) return { ...known, ref: ref + ' · ' + row!.id }
    }
    if (target.group === 'layout') {
      const row = report.layout?.[target.index]
      if (row && row.overflow > 0)
        return {
          topic: 'overflow',
          fact:
            'Horizontal overflow of ' +
            row.overflow +
            ' px at ' +
            row.width +
            ' px viewport width.',
          ref,
        }
    }
    if (target.group === 'links') {
      const row = report.links?.[target.index]
      if (row?.status === 404 || row?.status === 410)
        return {
          topic: 'link',
          fact: 'Sampled link returned HTTP ' + row.status + ' to HEAD.',
          ref,
        }
    }
    return
  }
  const run = runs.find((r) => r.id === target.run)
  const finding = run?.findings[target.index]
  const event = finding && run?.events[finding.event]
  if (!run || !finding || !event || !['passed', 'failed'].includes(run.status)) return
  const anchor = {
    ref: 'Event ' + (finding.event + 1) + ' · ' + event.ms + ' ms',
    event: finding.event,
  }
  const id = finding.id
  if (id === 'checkout-contract') {
    if (
      run.engine !== 'journey' ||
      event.assertion !== 'orbit.v1.submit' ||
      event.outcome !== 'error' ||
      !run.events
        .slice(0, finding.event)
        .some((e) => e.kind === 'network' && e.step === 'submit' && e.httpStatus === 422)
    )
      return
    return {
      ...anchor,
      topic: 'order',
      fact: 'Checkout order rejected with HTTP 422. Expected HTTP 201 and a confirmed order.',
    }
  }
  if (id.startsWith('axe-')) {
    const known = axeFact(id.slice(4))
    return known ? { ...known, ...anchor } : undefined
  }
  if (run.engine === 'security') {
    const rule = rules.find((r) => r.id === id)
    if (!rule || event.assertion !== rule.id || event.outcome !== 'error') return
    return {
      ...anchor,
      topic: 'policy',
      fact: 'Synthetic security control failed · ' + rule.title + '.',
      next: rule.advice,
    }
  }
  if (id === 'overflow')
    return {
      ...anchor,
      topic: 'overflow',
      fact: 'The document exceeded the viewport width. Horizontal overflow was recorded.',
    }
  if (id === 'network-offline')
    return {
      ...anchor,
      topic: 'offline',
      fact: 'Offline network interruption at order submission. No confirmation was observed.',
    }
  if (id === 'js-error')
    return {
      ...anchor,
      topic: 'script',
      fact: 'A JavaScript runtime error was recorded by the browser.',
    }
  if (['fixture-policy', 'stock-probes', 'response-error'].includes(id))
    return {
      ...anchor,
      topic: 'network',
      fact: 'A service response failed a network or policy check.',
    }
  if (event.outcome === 'error' && (id.startsWith('step-') || id.startsWith('local.')))
    return {
      ...anchor,
      topic: 'task',
      fact: 'A user task stopped at a failed functional check before the expected state was reached.',
    }
}

export const texts = (observation: Observation) => [observation.fact, ...topics.map((t) => t[1])]
export function selectGuide(observation: Observation, vectors: number[][]) {
  if (vectors.length !== topics.length + 1) throw Error('Invalid count')
  const reference = vectors[0]
  if (!reference || ![384, 1536].includes(reference.length)) throw Error('Invalid dimensions')
  const unit = vectors.map((v) => {
    if (!Array.isArray(v) || v.length !== reference.length || !v.every(Number.isFinite))
      throw Error('Invalid vector')
    const norm = Math.hypot(...v)
    if (!Number.isFinite(norm) || norm === 0) throw Error('Invalid norm')
    return v.map((x) => x / norm)
  })
  const matches = topics
    .map((topic, i) => ({
      topic,
      score: unit[i + 1].reduce((sum, x, k) => sum + x * unit[0][k], 0),
    }))
    .sort((a, b) => b.score - a.score)
  const best = matches[0]
  if (
    best.topic[0] !== observation.topic ||
    best.score < 0.28 ||
    best.score - matches[1].score < 0.035
  )
    return
  return { hypothesis: best.topic[2], next: observation.next ?? best.topic[3] }
}
