import { scenarioSchema, type Scenario, type Step } from '../../packages/protocol/index.ts'

/** Scenarios are small, declarative recipes. Reject unexpectedly large input before decoding the file. */
export const maxBytes = 16 * 1024

export async function readScenario(file: Pick<File, 'size' | 'arrayBuffer'>): Promise<Scenario> {
  if (file.size > maxBytes) throw new Error('Choose a scenario file of 16 KiB or less.')
  let value: unknown
  try {
    value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()))
  } catch {
    throw new Error('Could not read JSON. Choose a version 1 scenario file.')
  }
  const result = scenarioSchema.safeParse(value)
  if (!result.success) {
    const issue = result.error.issues[0]
    throw new Error(`Invalid ${issue.path.join('.') || 'scenario'}. ${issue.message.slice(0, 160)}`)
  }
  return result.data
}

export function editSteps(
  current: Step[],
  op:
    | { type: 'move'; from: number; to: number }
    | { type: 'insert'; at: number; step: Step }
    | { type: 'remove'; at: number },
): Step[] {
  const next = [...current]
  const inRange = (n: number) => Number.isInteger(n) && n > 0 && n < next.length
  if (op.type === 'move') {
    if (!inRange(op.from) || !inRange(op.to) || op.from === op.to) return current
    const [node] = next.splice(op.from, 1)
    next.splice(op.to, 0, node)
  } else if (op.type === 'remove') {
    if (!inRange(op.at)) return current
    next.splice(op.at, 1)
  } else {
    if (op.at !== next.length && !inRange(op.at)) return current
    next.splice(op.at, 0, op.step)
  }
  return scenarioSchema.shape.steps.safeParse(next).success ? next : current
}

/** Advisory preflight for the built-in fixture. Negative test cases can still run. */
export function firstGap(path: Step[]) {
  let screen: 'product' | 'cart' | 'checkout' | 'receipt' = 'product'
  let count = 0
  for (const [index, step] of path.entries()) {
    switch (step) {
      case 'visit':
        screen = 'product'
        break
      case 'reload':
        break
      case 'add':
        if (screen !== 'product')
          return { index, message: 'Return to the storefront before adding an item.' }
        if (count === 9) return { index, message: 'The demo cart holds at most nine items.' }
        count++
        break
      case 'cart':
        screen = 'cart'
        break
      case 'checkout':
        if (!count || screen !== 'cart')
          return { index, message: 'Add an item and view the cart before checkout.' }
        screen = 'checkout'
        break
      case 'submit':
        if (screen !== 'checkout')
          return { index, message: 'Start checkout before placing the order.' }
        screen = 'receipt'
        count = 0
        break
      case 'confirm':
        if (screen !== 'receipt')
          return { index, message: 'Place an order before verifying the receipt.' }
    }
  }
}
