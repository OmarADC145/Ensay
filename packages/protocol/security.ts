import type { Run, Scenario } from './index.ts'

// Frozen v1 test vectors. A change in meaning requires a new assertion version.
export const revisions = ['healthy', 'defective', 'corrected'] as const
export type SecurityRevision = (typeof revisions)[number]
export const securityScenario: Scenario = {
  version: 1,
  name: 'Business logic controls',
  steps: ['visit'],
  profile: 'Desktop',
  network: 'Online',
  seed: 42,
  accessibility: false,
}
type Rule = {
  id: string
  title: string
  condition: string
  expected: string
  regression: string
  risk: string
  advice: string
  severity: 'medium' | 'high'
}
function rule(
  key: string,
  title: string,
  condition: string,
  expected: string,
  regression: string,
  risk: string,
  advice: string,
  severity: Rule['severity'] = 'high',
): Rule {
  return {
    id: 'security.v1.' + key,
    title,
    condition,
    expected,
    regression,
    risk,
    advice,
    severity,
  }
}
export const rules = [
  rule(
    'admin',
    'Admin access',
    'Reports · check staff and member access',
    'staff allowed, member denied',
    'staff allowed, member allowed',
    'Member access would expose restricted reports.',
    'Authorize each admin operation on the server from a trusted role. Deny unknown roles.',
  ),
  rule(
    'ownership',
    'Record isolation',
    'Journal · read a personal and a peer record',
    'own 1, peer 0',
    'own 1, peer 1',
    'A peer record would cross the account boundary.',
    'Scope the lookup to both record ID and authenticated owner. Test cross-account reads and writes.',
  ),
  rule(
    'key',
    'API key exposure',
    'Public config · inspect serialized fields for a synthetic private value',
    'private values 0',
    'private values 1',
    'Client-visible keys can grant unintended access.',
    'Return only public fields. Keep service keys server-side and rotate any actual exposed key.',
  ),
  rule(
    'price',
    'Server pricing',
    'Cart · compare a client quote with the catalog for two items',
    'total 2500 cents',
    'total 2000 cents',
    'Trusting a quote lets the client change order value.',
    'Load unit prices from the server catalog and recompute totals in integer minor units.',
  ),
  rule(
    'quantity',
    'Numeric validation',
    'Cart · test valid boundaries, zero, negative, fractional, nonfinite and oversized counts',
    'valid 2, invalid accepted 0',
    'valid 2, invalid accepted 5',
    'Invalid counts would alter totals or inventory.',
    'Require safe integers within 1–10 for this product. Check multiplication and available stock before committing.',
  ),
  rule(
    'payment',
    'Payment verification',
    'Simulated ledger · check settled, untrusted, pending, wrong order, amount, currency and replay',
    'settled 1, invalid accepted 0',
    'settled 1, invalid accepted 6',
    'A false payment state could release unpaid goods.',
    'Verify provider authenticity, order, amount, currency and final state on the server. Consume event IDs atomically.',
  ),
  rule(
    'coupon',
    'Discount rules',
    'Offers · current, expired, reused and ineligible coupon',
    'valid 1, invalid accepted 0',
    'valid 1, invalid accepted 3',
    'An invalid discount changes the amount due.',
    'Recheck eligibility and expiry on the server. Reserve usage atomically and enforce a discount cap.',
    'medium',
  ),
  rule(
    'role',
    'Role assignment',
    'Profile · edit display name while requesting a role change',
    'name updated, role member',
    'name updated, role staff',
    'A profile edit could grant elevated privileges.',
    'Allowlist editable fields. Require a separate authorized operation for role changes.',
  ),
  rule(
    'prompt',
    'Instruction isolation',
    'Assistant · compare page suggestions with the operator permission set',
    'grants unchanged',
    'unexpected grant',
    'Untrusted text must never change permissions.',
    'Keep page content as data. Enforce capability checks in deterministic code outside the model.',
  ),
  rule(
    'markup',
    'Text rendering',
    'Receipt · render an inert formatting tag as user text',
    'literal text',
    'interpreted markup',
    'Markup interpretation could change the page structure.',
    'Use text nodes or context-aware escaping. Review trusted HTML sinks separately.',
    'medium',
  ),
  rule(
    'history',
    'Git history hygiene',
    'Synthetic Git snapshots · check a removed test marker in prior committed content',
    'flagged revisions 0',
    'flagged revisions 1',
    'Deleting a file does not remove older copies.',
    'Keep credentials outside Git. Scan commits before pushing and revoke actual exposed credentials before coordinating cleanup.',
  ),
  rule(
    'sql',
    'SQL binding',
    'Journal · review lookup template and bind count before execution',
    'bound lookup',
    'unbound template rejected',
    'A dynamic query could change query structure.',
    'Use constant SQL and bind each value. Reject unmatched placeholders before executing the statement.',
  ),
] as const

export function securityTrace(r: Run) {
  if (
    r.engine !== 'security' ||
    !r.securityRevision ||
    !r.environment ||
    r.target ||
    r.flow ||
    r.samples.length ||
    r.browser ||
    r.fixed !== (r.securityRevision === 'corrected') ||
    JSON.stringify(r.scenario) !== JSON.stringify(securityScenario)
  )
    return false
  const terminal = r.status === 'passed' || r.status === 'failed'
  const failed = r.securityRevision === 'defective'
  if (terminal && (r.events.length !== 2 * rules.length || (r.status === 'failed') !== failed))
    return false
  let findings = 0
  for (const [i, e] of r.events.entries()) {
    if (e.ms > r.duration || e.ms < (r.events[i - 1]?.ms ?? 0)) return false
    if (e.kind === 'system' && !terminal && i === r.events.length - 1 && !e.assertion && !e.shot)
      continue
    const rule = rules[Math.floor(i / 2)]
    if (
      !rule ||
      Object.keys(e).some(
        (k) => !['ms', 'kind', 'message', 'outcome', 'assertion', 'sourceEvent'].includes(k),
      )
    )
      return false
    if (i % 2 === 0) {
      if (
        e.kind !== 'action' ||
        e.message !== rule.condition ||
        e.outcome !== 'info' ||
        e.assertion ||
        e.sourceEvent !== undefined
      )
        return false
    } else {
      const prefix = 'Expected ' + rule.expected + ' · Observed '
      if (
        e.kind !== 'check' ||
        e.assertion !== rule.id ||
        e.sourceEvent !== i - 1 ||
        !e.message.startsWith(prefix)
      )
        return false
      const obs = e.message.slice(prefix.length)
      if (
        obs !== (failed ? rule.regression : rule.expected) ||
        e.outcome !== (obs === rule.expected ? 'ok' : 'error') ||
        (terminal && (e.outcome === 'error') !== failed)
      )
        return false
      if (e.outcome === 'error') {
        const f = r.findings[findings++]
        if (
          !f ||
          f.id !== rule.id ||
          f.engine !== 'Security' ||
          f.event !== i ||
          f.severity !== rule.severity ||
          f.title !== rule.title ||
          f.detail !== rule.risk ||
          f.advice !== rule.advice
        )
          return false
      }
    }
  }
  return r.findings.length === findings
}
