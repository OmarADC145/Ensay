import { describe, nextStep } from '../../packages/protocol/swarm.ts'
import type { PageReport } from '../../packages/protocol/connect.ts'

// No inspected page text or model responses enter these recommendations.
const advice: Record<string, string> = {
  'html-has-lang':
    'A screen reader may use the wrong pronunciation. Set the main language on the opening html tag, then repeat this check.',
  'html-lang-valid':
    'Screen readers may not recognize this language. Use a valid language tag such as en or es and confirm the pronunciation.',
  'document-title':
    'People may struggle to identify this tab. Give the page a short, unique title and check it after navigation.',
  'image-alt':
    'People using screen readers may miss an image’s purpose. Describe meaningful images. Use an empty alt attribute for purely decorative images.',
  'button-name':
    'A button may be announced without its action. Add visible text or an accessible name and test it with a screen reader.',
  'link-name':
    'A link may have no understandable destination. Give it descriptive text and check it outside the surrounding paragraph.',
  label:
    'A user may not know what belongs in this field. Associate a visible label with its input and confirm the name when focusing it.',
  'heading-order':
    'Skipped heading levels can obscure the structure. Review the outline and nest sections in order.',
  'page-has-heading-one':
    'People navigating by heading may miss the page topic. Add a descriptive first-level heading for the main content.',
  'duplicate-id-aria':
    'Duplicate references can announce the wrong label. Assign unique IDs and update the associated references.',
}

export function RuleAdvice({ issue }: { issue: NonNullable<PageReport['issues']>[number] }) {
  return (
    <>
      <p>{advice[issue.id] || issue.impact}</p>
      <code>
        {issue.id} · {issue.nodes} {issue.nodes === 1 ? 'element' : 'elements'} · 1280 px
      </code>
    </>
  )
}

export function NextStep({ report: r }: { report: PageReport }) {
  const concern = r.swarm?.agents.flatMap((a) => a.checks).find((c) => c.value > 0)
  const wide = r.layout?.find((l) => l.overflow > 0)
  const broken = r.links?.find((l) => l.status === 404 || l.status === 410)
  const issue = r.issues?.[0]
  return (
    <div role="note" className="cx-advice" aria-label="Next step">
      <strong>{r.limited ? 'Limited evidence' : 'What to check next'}</strong>
      <p>
        {r.limited ? (
          'The static copy was sparse or a selected resource could not be read. Compare it with the page in a real browser. This result cannot confirm a correction.'
        ) : broken ? (
          <>
            A visitor following <code>{broken.path}</code> may reach a missing page. The HEAD
            request returned HTTP {broken.status}. Confirm the link in your browser before changing
            it.
          </>
        ) : wide ? (
          <>
            Content is {wide.overflow} px wider than the {wide.width} px viewport. Visitors may have
            to scroll sideways. Check fixed widths and long text at this size.
          </>
        ) : issue ? (
          <>
            Open the accessibility finding for <code>{issue.id}</code> to see the recorded count and
            suggested correction.
          </>
        ) : concern ? (
          describe(concern) + '. ' + nextStep[concern.test]
        ) : r.swarm?.agents.some((a) => a.state === 'inconclusive') ||
          r.incomplete ||
          r.links?.some((l) => !l.status || l.status >= 300) ? (
          'Some results are inconclusive. Review them in your browser before drawing a conclusion.'
        ) : (
          'Try the main task with a keyboard and a narrow screen. This static inspection cannot establish whether a person can complete the task.'
        )}
      </p>
    </div>
  )
}
