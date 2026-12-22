export const agents = ['mobile', 'keyboard', 'reader'] as const
export type Agent = (typeof agents)[number]
export type Pace = 'auto' | 'eco' | 'off'
export const profiles = {
  mobile: {
    name: 'Pixel',
    role: 'Mobile shopper',
    goal: 'Check small screens and tap targets',
    width: 320,
  },
  keyboard: {
    name: 'Tab',
    role: 'Keyboard user',
    goal: 'Reach controls without a mouse',
    width: 1280,
  },
  reader: {
    name: 'Lens',
    role: 'Large text reader',
    goal: 'Read the page with enlarged text',
    width: 768,
  },
} as const
export type Observation = {
  test: 'overflow' | 'tap' | 'focus' | 'clip'
  value: number
  sample: number
  unit: 'px' | 'controls' | 'blocks'
}
export type AgentTrace = {
  agent: Agent
  startMs: number
  endMs?: number
  state: 'running' | 'review' | 'clear' | 'inconclusive'
  checks: Observation[]
}
export type Swarm = { version: 1; parallelism: number; peak: number; agents: AgentTrace[] }
export const nextStep: Record<Observation['test'], string> = {
  overflow: 'Check fixed widths and long words at this screen size.',
  tap: 'Check spacing around controls smaller than 24 × 24 px. Inline elements and exceptions need manual review.',
  focus:
    'Repeat the Tab sequence in the live app. Check hidden focus, clipped controls and tab order.',
  clip: 'Look for hard heights and hidden overflow. Repeat with larger text in a real browser.',
}
export function describe(check: Observation) {
  const { value, sample, test } = check
  if (test === 'overflow') return value + ' px horizontal overflow at ' + sample + ' px'
  if (!sample)
    return test === 'clip' ? 'No eligible text blocks' : 'No eligible controls in this sample'
  if (test === 'tap')
    return value + ' of ' + sample + ' controls smaller than 24 px in either dimension'
  if (test === 'focus') return value + ' of ' + sample + ' Tab stops outside the visible area'
  return value + ' of ' + sample + ' text blocks clipped with larger text'
}
