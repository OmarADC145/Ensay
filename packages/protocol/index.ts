import { revisions, type SecurityRevision } from './security.ts'
import { z } from 'zod'
import { targetSchema, flowSchema, type Flow, type Target, type Environment } from './local.ts'
export * from './local.ts'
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
  target?: Target
  flow?: Flow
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
  node?: string
  assertion?: string
  httpStatus?: number
  point?: { x: number; y: number }
  resource?: 'document' | 'script' | 'stylesheet' | 'image' | 'font' | 'xhr' | 'fetch'
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  endpoint?: string
  decision?: 'primary' | 'alternative' | 'take' | 'skip'
  sourceEvent?: number
}
export interface Sample {
  ms: number
  latency: number
  ok: boolean
}
export interface Run {
  version: 1
  id: string
  target?: Target
  flow?: Flow
  environment?: Environment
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
  engine: 'journey' | 'load' | 'local' | 'security'
  securityRevision?: SecurityRevision
}
export interface State {
  projects: Project[]
  runs: Run[]
  desktop?: boolean
  retention: number
  resources: {
    cores: number
    freeMB: number
    storedBytes?: number
    lowResource?: boolean
    rssMB?: number
  }
  lab: string
}
export const runInput = z.strictObject({
  projectId: z.string(),
  scenario: scenarioSchema,
  engine: z.enum(['journey', 'load', 'local', 'security']),
  securityRevision: z.enum(revisions).optional(),
  flow: flowSchema.optional(),
  expectedTarget: targetSchema.optional(),
  replay: z.string().optional(),
  team: z.enum(['auto', 'eco']).optional(),
})
export type RunInput = z.infer<typeof runInput>
export interface EngineContext {
  run: Run
  lab: string
  authority?: string
  signal: AbortSignal
  emit: (e: RunEvent) => void
  sample: (s: Sample) => void
  finding: (f: Finding) => void
  saveShot: (png: Buffer) => string
}
export type Engine = (ctx: EngineContext) => Promise<Exclude<Status, 'running'>>

export function localScenario(flow: Flow): Scenario {
  return {
    ...checkout,
    steps: ['visit'],
    name: flow.name,
    network: flow.network ?? 'Online',
    profile: flow.profile,
    seed: flow.seed,
    accessibility: flow.accessibility,
  }
}
