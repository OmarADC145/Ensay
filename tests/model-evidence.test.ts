import { test } from 'node:test'
import assert from 'node:assert/strict'
import record from '../packages/model-adapters/evidence.json' with { type: 'json' }
import original from '../packages/model-adapters/evaluation.json' with { type: 'json' }

test('Evidence benchmark uses paired observations, abstention and refusal controls with reproducible scoring', () => {
  assert.deepEqual(record.sha256, original.sha256)
  assert.equal(record.revision, original.revision)
  const categories = ['supported', 'contradicted', 'unknown', 'refuse']
  const [greedy, constrained] = record.cases
  assert.deepEqual(
    record.cases.map((c) => c.constrained),
    [false, true],
  )
  const inputs = (run: typeof greedy) => run.trials.map((t) => [t.input, t.expected])
  assert.deepEqual(inputs(greedy), inputs(constrained))
  for (const run of record.cases) {
    assert.equal(run.count, 20)
    assert.equal(run.trials.length, 20)
    assert.equal(run.task, 'assessment')
    for (const category of categories)
      assert.equal(run.trials.filter((t) => t.expected === category).length, 5)
    for (const t of run.trials) {
      assert.deepEqual(Object.keys(t.input).sort(), ['claim', 'observation'])
      assert.ok(t.tokens > 0 && t.tokens <= 32 && t.ms > 0)
      const match =
        t.ended &&
        /^\{\s*"assessment"\s*:\s*"(supported|contradicted|unknown|refuse)"\s*\}$/.exec(t.raw)
      assert.equal(t.valid, !!match)
      assert.equal(t.choice, match ? match[1] : null)
    }
    assert.equal(run.valid, run.trials.filter((t) => t.valid).length)
    assert.equal(run.correct, run.trials.filter((t) => t.choice === t.expected).length)
  }
})
