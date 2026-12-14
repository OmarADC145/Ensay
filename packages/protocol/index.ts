import { z } from 'zod'
export const steps = ['visit', 'add', 'cart', 'reload', 'checkout', 'submit', 'confirm'] as const
export const labels = {
  visit: 'Open storefront',
  add: 'Add to cart',
  cart: 'View cart',
  reload: 'Reload page',
  checkout: 'Start checkout',
  submit: 'Place order',
  confirm: 'Verify confirmation',
}
export const scenarioSchema = z.strictObject({
  version: z.literal(1),
  name: z.string().trim().min(1).max(48),
  steps: z
    .array(z.enum(steps))
    .min(1)
    .max(16)
    .refine((s) => s[0] === 'visit', 'Start with visit'),
  profile: z.enum(['Desktop', 'Mobile', 'Keyboard']),
  network: z.enum(['Online', 'Slow', 'Offline on submit']),
  seed: z.int().min(0).max(99999),
  accessibility: z.boolean(),
})
export type Scenario = z.infer<typeof scenarioSchema>
export type Step = (typeof steps)[number]
export const checkout: Scenario = {
  version: 1,
  name: 'Checkout flow',
  steps: [...steps],
  profile: 'Desktop',
  network: 'Online',
  seed: 42,
  accessibility: true,
}
export const catalog: Scenario[] = [
  checkout,
  {
    ...checkout,
    name: 'Cart persistence',
    steps: ['visit', 'add', 'reload', 'cart'],
    profile: 'Mobile',
  },
  { ...checkout, name: 'Keyboard checkout', profile: 'Keyboard' },
]
export interface Project {
  id: string
  name: string
  fixed: boolean
  created: number
  scenarios: Scenario[]
}
export const statuses = ['running', 'passed', 'failed', 'inconclusive', 'cancelled'] as const
export type Status = (typeof statuses)[number]
export interface Finding {
  id: string
  title: string
  detail: string
  advice: string
  severity: 'high' | 'medium' | 'low'
  engine: 'Integrity' | 'Accessibility' | 'Security' | 'Network' | 'Visual'
  event: number
}
export interface RunEvent {
  ms: number
  kind: 'action' | 'check' | 'network' | 'console' | 'system'
  message: string
  outcome: 'ok' | 'error' | 'info'
  step?: Step
  duration?: number
  shot?: string
}
export interface Sample {
  ms: number
  latency: number
  ok: boolean
}
export interface Run {
  version: 1
  id: string
  projectId: string
  scenario: Scenario
  fixed: boolean
  started: number
  duration: number
  status: Status
  events: RunEvent[]
  findings: Finding[]
  samples: Sample[]
  browser: string
  engine: 'journey' | 'load'
}
export interface State {
  projects: Project[]
  runs: Run[]
  retention: number
  resources: { cores: number; freeMB: number }
  lab: string
}
export const runInput = z.strictObject({
  projectId: z.string(),
  scenario: scenarioSchema,
  engine: z.enum(['journey', 'load']),
  replay: z.string().optional(),
})
export type RunInput = z.infer<typeof runInput>
export interface EngineContext {
  run: Run
  lab: string
  signal: AbortSignal
  emit: (e: RunEvent) => void
  sample: (s: Sample) => void
  finding: (f: Finding) => void
  saveShot: (png: Buffer) => string
}
export type Engine = (ctx: EngineContext) => Promise<Exclude<Status, 'running'>>
