import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkout, labels, type Run, type RunEvent } from '../packages/protocol/index.ts'
import {
  checkoutVerified,
  compareConditions,
  findBaseline,
  pairedFrames,
} from '../apps/dashboard/comparison.ts'

function fixture(fixed: boolean): Run {
  const scenario = structuredClone(checkout)
  const events: RunEvent[] = []
  const findings: Run['findings'] = []
  for (const step of scenario.steps) {
    events.push({ ms: events.length, kind: 'action', outcome: 'info', step, message: labels[step] })
    const submit = step === 'submit'
    if (submit) {
      events.push({
        ms: events.length,
        kind: 'network',
        outcome: fixed ? 'ok' : 'error',
        step,
        message: 'POST /api/orders → ' + (fixed ? '201' : '422'),
      })
      if (!fixed)
        findings.push({
          event: events.length,
          id: 'checkout-contract',
          engine: 'Integrity',
          title: 'Checkout',
          detail: '422',
          advice: 'Fix',
          severity: 'high',
        })
    }
    const suffix =
      !fixed && submit
        ? ' · HTTP 422 · expected 201'
        : !fixed && step === 'confirm'
          ? ' · receipt missing'
          : ''
    events.push({
      ms: events.length,
      kind: 'check',
      outcome: suffix ? 'error' : 'ok',
      step,
      shot: 'a'.repeat(64),
      message: labels[step] + suffix,
    })
  }
  events.push({
    ms: 20,
    step: 'confirm',
    kind: 'check',
    outcome: 'ok',
    message: 'axe-core · 32 rules passed',
  })
  return {
    version: 1,
    id: fixed ? 'b' : 'a',
    projectId: 'project',
    started: fixed ? 20 : 1,
    fixed,
    status: fixed ? 'passed' : 'failed',
    engine: 'journey',
    browser: 'Chromium v1',
    duration: 12,
    scenario,
    events,
    findings,
    samples: [],
  }
}

test('verification requires a matched broken → fixed journey with both order and receipt evidence', () => {
  const a = fixture(false)
  const b = fixture(true)
  assert.equal(checkoutVerified(a, b), true)
  assert.equal(checkoutVerified(b, a), false)
  assert.equal(pairedFrames(a, b).length, a.scenario.steps.length)
  for (const run of [a, b]) {
    // Removing even one event from this minimal sequence makes the proof incomplete.
    for (let i = 0; i < run.events.length; i++) {
      const copy = structuredClone(run)
      copy.events.splice(i, 1)
      assert.equal(
        run.fixed ? checkoutVerified(a, copy) : checkoutVerified(copy, b),
        false,
        `event ${i}`,
      )
    }
  }
  a.findings[0].event--
  assert.equal(checkoutVerified(a, b), false)
})

test('a shorter run, changed environment, missing check, or wrong response cannot verify a fix', () => {
  const a = fixture(false)
  for (const mutate of [
    (r: Run) => r.scenario.steps.pop(),
    (r: Run) => r.scenario.seed++,
    (r: Run) => (r.scenario.network = 'Slow'),
    (r: Run) => (r.scenario.profile = 'Keyboard'),
    (r: Run) => (r.scenario.accessibility = false),
    (r: Run) => (r.projectId = 'other'),
    (r: Run) => (r.browser = 'Chromium v2'),
    (r: Run) => (r.fixed = false),
    (r: Run) => (r.started = 0),
    (r: Run) => (r.status = 'cancelled'),
    (r: Run) => (r.engine = 'load'),
    (r: Run) => (r.events.find((e) => e.kind === 'network')!.message = 'POST /api/orders → 200'),
    (r: Run) => (r.events.find((e) => e.step === 'confirm' && e.shot)!.outcome = 'error'),
    (r: Run) => (r.events.at(-1)!.message = 'Unexpected assertion'),
  ]) {
    const copy = fixture(true)
    mutate(copy)
    assert.equal(checkoutVerified(a, copy), false, mutate.toString())
  }
})

test('default baseline prefers the last matching opposite revision in this project', () => {
  const a = fixture(false),
    b = fixture(true)
  const c = fixture(false)
  c.id = 'c'
  c.started = 12
  c.scenario.seed = 123
  assert.deepEqual(compareConditions(b, c), ['seed'])
  assert.equal(findBaseline([b, c, a], b), a)
  assert.equal(findBaseline([b], b), undefined)
})
