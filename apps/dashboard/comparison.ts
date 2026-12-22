import { labels, type Run } from '../../packages/protocol/index.ts'
import { verifyRepair, compareConditions } from '../../packages/protocol/compare.ts'
export {
  verifyRepair,
  checkoutVerified,
  compareConditions,
} from '../../packages/protocol/compare.ts'

export function findBaseline(runs: Run[], b: Run) {
  const options = runs
    .filter((a) => a.id !== b.id && a.projectId === b.projectId)
    .sort((a, b) => b.started - a.started)
  const previous = options.filter((a) => a.started < b.started)
  const matched = previous.filter((a) => !compareConditions(a, b).length)
  return (
    matched.find((a) => verifyRepair(a, b)) ??
    matched.find((a) => a.fixed !== b.fixed || a.target?.revision !== b.target?.revision) ??
    matched[0] ??
    previous.find((a) => a.engine === b.engine) ??
    previous[0] ??
    options.at(-1)
  )
}

export function frames(run: Run) {
  const count = new Map<string, number>()
  return run.events.flatMap((event, index) => {
    const { step, node, shot } = event
    if (event.kind !== 'check' || !shot || (!step && !node)) return []
    const id = event.assertion ?? 'orbit.v1.' + step
    const n = (count.get(id) ?? 0) + 1
    count.set(id, n)
    const label = step ? labels[step] : node!
    return [{ event, index, step, label, shot, key: id + ':' + n }]
  })
}

export function pairedFrames(a: Run, b: Run) {
  const candidate = frames(b)
  return frames(a).flatMap((before) => {
    const after = candidate.find((s) => s.key === before.key)
    return after ? [{ before, after }] : []
  })
}
