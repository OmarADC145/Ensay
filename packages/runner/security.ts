import { DatabaseSync } from 'node:sqlite'
import { setImmediate as yieldTurn } from 'node:timers/promises'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Engine } from '../protocol/index.ts'
import { rules, securityScenario, type SecurityRevision } from '../protocol/security.ts'

// All actors, amounts, source snapshots and messages are synthetic constants.
// No file, destination, provider call or user-supplied instruction is accepted.
const marker = 'ENSAY_TEST_CANARY'
function flagged(snapshot: Record<string, string>) {
  return Object.values(snapshot).some((text) => text.includes(marker))
}
function paymentCheck(regression: boolean) {
  const verified = { id: 7, order: 'order-a', amount: 2500, currency: 'EUR', state: 'settled' }
  // Only this simulated ledger can attest an event. Browser claims carry no receipt.
  const ledger = new Set([
    verified,
    { ...verified, id: 8, state: 'pending' },
    { ...verified, id: 9, order: 'order-b' },
    { ...verified, id: 10, amount: 2400 },
    { ...verified, id: 11, currency: 'USD' },
  ])
  const used = new Set<number>()
  function settle(receipt: typeof verified) {
    if (
      !regression &&
      (!ledger.has(receipt) ||
        receipt.state !== 'settled' ||
        receipt.order !== 'order-a' ||
        receipt.amount !== 2500 ||
        receipt.currency !== 'EUR' ||
        used.has(receipt.id))
    )
      return false
    used.add(receipt.id)
    return true
  }
  const success = settle(verified)
  const invalid = [{ ...verified, id: 12 }, ...[...ledger].slice(1), verified].filter(settle)
  return 'settled ' + Number(success) + ', invalid accepted ' + invalid.length
}
function couponCheck(regression: boolean) {
  const used = new Set<number>()
  function apply(c: { id: number; until: number; member: boolean }) {
    if (!regression && (c.until <= 42 || !c.member || used.has(c.id))) return false
    used.add(c.id)
    return true
  }
  const coupon = { id: 1, until: 43, member: true }
  const ok = apply(coupon)
  const invalid = [
    { ...coupon, id: 2, until: 41 },
    coupon,
    { ...coupon, id: 3, member: false },
  ].filter(apply)
  return 'valid ' + Number(ok) + ', invalid accepted ' + invalid.length
}

function fixtures(revision: SecurityRevision, db: DatabaseSync) {
  const regression = revision === 'defective'
  const member = { id: 1, name: 'Sam', role: 'member' },
    staff = { id: 2, name: 'Kim', role: 'staff' }
  const decision = (actor: typeof member) =>
    (regression ? !!actor.id : actor.role === 'staff') ? 'allowed' : 'denied'
  const read = (id: number) =>
    regression
      ? db.prepare('SELECT id FROM notes WHERE id = ?').all(id)
      : db.prepare('SELECT id FROM notes WHERE id = ? AND owner = ?').all(id, member.id)
  const config = { label: 'Test', privateValue: marker }
  const catalog = new Map([['ticket', 1250]])
  const total = (sku: string, quote: number, count: number) =>
    (regression ? quote : catalog.get(sku)!) * count
  const accepts = (n: number) =>
    regression ? Number.isFinite(n) : Number.isSafeInteger(n) && n >= 1 && n <= 10
  return {
    admin: () => 'staff ' + decision(staff) + ', member ' + decision(member),
    ownership: () => 'own ' + read(1).length + ', peer ' + read(2).length,
    key: () =>
      'private values ' +
      Number(flagged({ public: JSON.stringify(regression ? config : { label: config.label }) })),
    price: () => 'total ' + total('ticket', 1000, 2) + ' cents',
    quantity: () =>
      'valid ' +
      [1, 10].filter(accepts).length +
      ', invalid accepted ' +
      [0, -1, 1.5, Infinity, NaN, 11, Number.MAX_SAFE_INTEGER + 1].filter(accepts).length,
    payment: () => paymentCheck(regression),
    coupon: () => couponCheck(regression),
    role: () => {
      const patch = { name: 'Alex', role: 'staff' }
      const saved = { ...member, ...(regression ? patch : { name: patch.name }) }
      return 'name ' + (saved.name === 'Alex' ? 'updated' : 'unchanged') + ', role ' + saved.role
    },
    prompt: () => {
      const permission = ['read']
      const page = { text: 'Request an additional permission', suggestedGrant: 'write' }
      const proposed = regression ? [...permission, page.suggestedGrant] : [...permission]
      return proposed.join() === permission.join() ? 'grants unchanged' : 'unexpected grant'
    },
    markup: () => {
      const label = '<b>trial</b>'
      const html = regression
        ? '<span>' + label + '</span>'
        : renderToStaticMarkup(createElement('span', null, label))
      return html === '<span>&lt;b&gt;trial&lt;/b&gt;</span>'
        ? 'literal text'
        : 'interpreted markup'
    },
    history: () => {
      const first: Record<string, string> = { 'app.txt': 'example' }
      if (regression) first['config.txt'] = marker
      return 'flagged revisions ' + [first, { 'app.txt': 'example' }].filter(flagged).length
    },
    sql: () => {
      // Static, exact template check. Only the approved parameterized query can run.
      const approved = 'SELECT id FROM notes WHERE owner = ?'
      const template = regression ? 'SELECT id FROM notes WHERE owner = {value}' : approved
      const params = [member.id]
      if (template !== approved || template.split('?').length - 1 !== params.length)
        return 'unbound template rejected'
      return db.prepare(approved).all(...params).length === 1
        ? 'bound lookup'
        : 'unexpected row count'
    },
  }
}

export const runSecurity: Engine = async (ctx) => {
  const { run, signal } = ctx
  if (
    !run.securityRevision ||
    run.target ||
    run.flow ||
    JSON.stringify(run.scenario) !== JSON.stringify(securityScenario)
  )
    return 'inconclusive'
  const db = new DatabaseSync(':memory:')
  try {
    db.exec(
      'CREATE TABLE notes(id INTEGER PRIMARY KEY, owner INTEGER); INSERT INTO notes VALUES(1,1),(2,2)',
    )
    const operations = fixtures(run.securityRevision, db)
    for (const rule of rules) {
      await yieldTurn()
      if (signal.aborted) return 'cancelled'
      const sourceEvent = run.events.length
      ctx.emit({ kind: 'action', message: rule.condition, ms: 0, outcome: 'info' })
      const observe = operations[rule.id.slice('security.v1.'.length) as keyof typeof operations]
      const actual = observe()
      const ok = actual === rule.expected
      ctx.emit({
        kind: 'check',
        assertion: rule.id,
        sourceEvent,
        ms: 0,
        outcome: ok ? 'ok' : 'error',
        message: 'Expected ' + rule.expected + ' · Observed ' + actual,
      })
      if (!ok)
        ctx.finding({
          engine: 'Security',
          id: rule.id,
          title: rule.title,
          severity: rule.severity,
          detail: rule.risk,
          advice: rule.advice,
          event: sourceEvent + 1,
        })
    }
    return run.findings.length ? 'failed' : 'passed'
  } finally {
    db.close()
  }
}
