import test from 'node:test'
import assert from 'node:assert/strict'
import { editSteps, firstGap, maxBytes, readScenario } from '../apps/dashboard/scenario-edit.ts'
import { catalog, checkout, scenarioSchema, type Step } from '../packages/protocol/index.ts'

test('studio reorders duplicate steps by position without mutating a shared template', () => {
  const steps: Step[] = ['visit', 'add', 'cart', 'add']
  const moved = editSteps(steps, { type: 'move', from: 3, to: 1 })
  assert.deepEqual(steps, ['visit', 'add', 'cart', 'add'])
  assert.deepEqual(moved, ['visit', 'add', 'add', 'cart'])
  assert.deepEqual(editSteps(moved, { type: 'remove', at: 2 }), ['visit', 'add', 'cart'])
  assert.deepEqual(editSteps(moved, { type: 'insert', at: 4, step: 'reload' }), [
    'visit',
    'add',
    'add',
    'cart',
    'reload',
  ])
})

test('studio protects the initial visit and enforces a bounded journey', () => {
  const steps = checkout.steps
  for (const i of [-1, 0, 2.5, 99]) {
    assert.equal(editSteps(steps, { type: 'move', from: i, to: 1 }), steps)
    assert.equal(editSteps(steps, { type: 'move', from: 1, to: i }), steps)
    assert.equal(editSteps(steps, { type: 'remove', at: i }), steps)
    assert.equal(editSteps(steps, { type: 'insert', at: i, step: 'cart' }), steps)
  }
  let path: Step[] = ['visit']
  for (let i = 1; i <= 20; i++) {
    path = editSteps(path, { type: 'insert', at: path.length, step: 'cart' })
  }
  assert.equal(path.length, 16)
})

test('studio flags an unreachable action without blocking deliberate negative tests', () => {
  for (const scenario of catalog) assert.equal(firstGap(scenario.steps), undefined)
  const negative = scenarioSchema.parse({ ...checkout, steps: ['visit', 'confirm'] })
  assert.equal(firstGap(negative.steps)?.index, 1)
  assert.equal(firstGap(['visit', 'cart', 'checkout'])?.index, 2)
  assert.equal(firstGap(['visit', ...Array<Step>(10).fill('add')])?.index, 10)
})

test('studio imports declarative version 1 scenarios only', async () => {
  const asFile = (value: unknown) => new Blob([JSON.stringify(value)])
  assert.deepEqual(await readScenario(asFile(checkout)), checkout)
  for (const invalid of [
    { url: 'http://example.invalid' },
    { version: 2 },
    { steps: ['visit', 'click'] },
    { steps: ['checkout'] },
    { seed: -1 },
    { seed: 100000 },
  ]) {
    await assert.rejects(readScenario(asFile({ ...checkout, ...invalid })), /Invalid/)
  }
  await assert.rejects(readScenario(new Blob(['{'])), /Could not read JSON/)
  const invalidUtf8 = new TextEncoder().encode(JSON.stringify(checkout))
  invalidUtf8[invalidUtf8.indexOf('C'.charCodeAt(0))] = 0xff
  await assert.rejects(readScenario(new Blob([invalidUtf8])), /Could not read JSON/)
  await assert.rejects(
    readScenario({
      size: maxBytes + 1,
      arrayBuffer: () => {
        throw new Error('Should not be read')
      },
    }),
    /16 KiB/,
  )
})
