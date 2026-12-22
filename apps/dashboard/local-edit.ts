import { flowSchema, targetSchema, type Action, type Flow } from '../../packages/protocol/local.ts'

export type Operation = Action['op']

export function localTarget(address: string, revision: string, screenshots: boolean) {
  // Deliberately avoid URL normalization. Reject userinfo, unusual IPv4 formats and suffixes.
  const match = /^http:\/\/(?:localhost|127\.0\.0\.1):([1-9][0-9]{3,4})\/?$/.exec(address)
  const result = targetSchema.safeParse({ port: Number(match?.[1]), revision, screenshots })
  return result.success && result.data.port !== 11434 ? result.data : undefined
}

export function createNode(nodes: Action[], op: Operation): Action {
  const base = op === 'ifVisible' ? 'branch' : op
  let id = base
  for (let n = 2; nodes.some((node) => node.id === id); n++) id = base + '-' + n
  const testId = 'element'
  switch (op) {
    case 'choose':
      return { id, op, testId, alternative: 'alternate' }
    case 'response':
      return { id, op, path: '/api/status', method: 'GET', status: 200 }
    case 'route':
    case 'visit':
      return { id, op, path: '/' }
    case 'reload':
      return { id, op }
    case 'click':
      return { id, op, testId, repeat: 1 }
    case 'fill':
      return { id, op, testId, value: 'Name' }
    case 'missing':
    case 'visible':
      return { id, op, testId }
    case 'contains':
      return { id, op, testId, text: 'Expected text' }
    case 'ifVisible':
      return { id, op, testId, skip: 1 }
  }
}
export function reorder(nodes: Action[], from: number, to: number): Action[] {
  if (
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    from < 1 ||
    to < 1 ||
    from === to ||
    from >= nodes.length - 1 ||
    to >= nodes.length - 1
  )
    return nodes
  const next = nodes.slice()
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}

export function validate(
  flow: Flow,
): { valid: Flow; error?: never } | { valid?: never; error: string } {
  const result = flowSchema.safeParse(flow)
  if (result.success) return { valid: result.data }
  const issue = result.error.issues[0]
  const field = issue.path.at(-1)
  const index = issue.path[1]
  const prompts: Record<string, string> = {
    name: 'Give the scenario a name up to 48 characters.',
    seed: 'Enter a whole seed from 0 to 99999.',
    patience: 'Enter a whole patience value from 300 to 5000 ms.',
    id: 'Start with a letter. Use 1–32 lowercase letters, digits, underscores or hyphens. The ID accessibility is reserved.',
    path: 'Use a local path starting with / and no query, fragment or parent segment.',
    testId: 'Use 1–50 letters, digits, underscores or hyphens in the test ID.',
    text: 'Enter 1–80 characters of expected text.',
  }
  const hint =
    typeof field === 'string' && Object.hasOwn(prompts, field) ? prompts[field] : issue.message
  return { error: typeof index === 'number' ? 'Step ' + (index + 1) + ' · ' + hint : hint }
}

export async function importFlow(file: Pick<File, 'size' | 'arrayBuffer'>): Promise<Flow> {
  if (file.size > 16 * 1024) throw Error('Scenario files must be 16 KiB or smaller.')
  const bytes = await file.arrayBuffer()
  const result = flowSchema.safeParse(
    JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)),
  )
  if (!result.success)
    throw Error('Expected a local v2 scenario with valid steps and a final assertion.')
  return result.data
}

export function summary(node: Action) {
  switch (node.op) {
    case 'choose':
      return node.testId + ' or ' + node.alternative
    case 'response':
      return node.method + ' ' + node.path + ' → ' + node.status
    case 'route':
    case 'visit':
      return node.path
    case 'reload':
      return 'Current page'
    case 'click':
      return node.testId + (node.repeat > 1 ? ' × ' + node.repeat : '')
    case 'ifVisible':
      return node.testId + ' · Else skip ' + node.skip
    case 'contains':
      return node.testId + ' · “' + node.text + '”'
    case 'fill':
      return node.testId + ' ← ' + node.value
    case 'missing':
    case 'visible':
      return node.testId
  }
}
