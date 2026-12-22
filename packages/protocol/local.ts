import { z } from 'zod'
export const targetSchema = z.strictObject({
  port: z.int().min(1024).max(65535),
  revision: z.string().regex(/^[A-Za-z0-9_.-]{1,40}$/),
  screenshots: z.boolean(),
  scope: z.enum(['inspect', 'interact', 'disposable']).optional(),
})
export type Target = z.infer<typeof targetSchema>
export const idSchema = z.string().regex(/^[a-z][a-z0-9_-]{0,31}$/)
export const pathSchema = z
  .string()
  .max(120)
  .regex(/^\/(?:[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)*\/)*(?:[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)*)?$/)
const nodeId = { id: idSchema.refine((v) => v !== 'accessibility', 'Reserved node ID') }
const control = { ...nodeId, testId: z.string().regex(/^[\w-]{1,50}$/) }
export const inputs = ['Name', 'Email', 'Task', 'Search'] as const
export const scopes = {
  inspect: 'Read static content without JavaScript, API assertions or axe',
  interact: 'Run browser actions and same-port GET requests',
  disposable: 'Allow in-memory synthetic API writes. No writes reach your server',
} as const
export const verbs = ['GET', 'POST', 'PATCH', 'DELETE'] as const
export const assertions = ['visible', 'contains', 'route', 'response', 'missing']
export const actionSchema = z.discriminatedUnion('op', [
  z.strictObject({ ...nodeId, op: z.literal('visit'), path: pathSchema }),
  z.strictObject({ ...nodeId, op: z.literal('reload') }),
  z.strictObject({ ...nodeId, op: z.literal('route'), path: pathSchema }),
  z.strictObject({
    ...nodeId,
    op: z.literal('response'),
    path: pathSchema,
    method: z.enum(verbs),
    status: z.int().min(200).max(299),
    field: z
      .string()
      .regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,39}$/)
      .optional(),
  }),
  z.strictObject({ ...control, op: z.literal('missing') }),
  z.strictObject({ ...control, op: z.literal('choose'), alternative: control.testId }),
  z.strictObject({ ...control, op: z.literal('click'), repeat: z.int().min(1).max(3) }),
  z.strictObject({ ...control, op: z.literal('fill'), value: z.enum(inputs) }),
  z.strictObject({ ...control, op: z.literal('visible') }),
  z.strictObject({ ...control, op: z.literal('contains'), text: z.string().trim().min(1).max(80) }),
  z.strictObject({ ...control, op: z.literal('ifVisible'), skip: z.int().min(1).max(4) }),
])
export type Action = z.infer<typeof actionSchema>
export const flowSchema = z
  .strictObject({
    version: z.literal(2),
    name: z.string().trim().min(1).max(48),
    profile: z.enum(['Desktop', 'Mobile', 'Keyboard']),
    patience: z.int().min(300).max(5000),
    seed: z.int().min(0).max(99999),
    accessibility: z.boolean(),
    nodes: z.array(actionSchema).min(2).max(16),
    persona: z.enum(['Standard', 'Beginner', 'Impatient', 'Returning']).optional(),
    network: z.enum(['Online', 'Slow']).optional(),
    actionBudget: z.int().min(1).max(20).optional(),
  })
  .superRefine(({ nodes }, ctx) => {
    const responses = nodes.flatMap((n) => (n.op === 'response' ? [n.method + ' ' + n.path] : []))
    if (new Set(responses).size !== responses.length)
      ctx.addIssue({
        code: 'custom',
        message: 'Use a single response assertion per method and path.',
      })
    if (nodes.some((n) => n.op === 'choose' && n.testId === n.alternative))
      ctx.addIssue({ code: 'custom', message: 'Choose requires two distinct test IDs.' })
    if (nodes[0]?.op !== 'visit') ctx.addIssue({ code: 'custom', message: 'Start with a visit.' })
    if (!assertions.includes(nodes.at(-1)?.op || ''))
      ctx.addIssue({ code: 'custom', message: 'End with a required assertion.' })
    if (new Set(nodes.map((n) => n.id)).size !== nodes.length)
      ctx.addIssue({ code: 'custom', message: 'Node IDs must be unique.' })
    if (nodes.reduce((sum, n) => sum + (n.op === 'click' ? n.repeat : 1), 0) > 20)
      ctx.addIssue({ code: 'custom', message: 'Limit actions to 20.' })
    if (nodes.some((n, i) => n.op === 'ifVisible' && i + n.skip >= nodes.length - 1))
      ctx.addIssue({ code: 'custom', message: 'Branches must preserve the last assertion.' })
  })
export type Flow = z.infer<typeof flowSchema>
export function outsideScope(flow: Flow, target: Pick<Target, 'scope'>) {
  return flow.nodes.some(
    (n) =>
      (target.scope === 'inspect' &&
        (flow.accessibility || ['fill', 'click', 'choose', 'response'].includes(n.op))) ||
      (n.op === 'response' &&
        (n.path.startsWith('/__ensay/')
          ? target.scope !== 'disposable' ||
            !(
              (n.path === '/__ensay/session' && ['POST', 'DELETE'].includes(n.method)) ||
              n.path === '/__ensay/notes'
            )
          : n.method !== 'GET')),
  )
}
export const inspectFlow: Flow = {
  version: 2,
  name: 'Inspect home',
  profile: 'Desktop',
  patience: 2000,
  seed: 42,
  accessibility: false,
  nodes: [
    { id: 'home', op: 'visit', path: '/' },
    { id: 'location', op: 'route', path: '/' },
  ],
}
export const defaultFlow: Flow = {
  version: 2,
  name: 'Task persistence',
  profile: 'Desktop',
  patience: 2000,
  seed: 42,
  accessibility: true,
  nodes: [
    { id: 'open', op: 'visit', path: '/' },
    { id: 'write', op: 'fill', testId: 'task', value: 'Task' },
    { id: 'add', op: 'click', testId: 'add', repeat: 1 },
    { id: 'refresh', op: 'reload' },
    { id: 'saved', op: 'visible', testId: 'saved' },
  ],
}
export const sampleValues = {
  Name: 'Alex Example',
  Email: 'alex@example.invalid',
  Task: 'Book a train',
  Search: 'Coffee',
}
export const environmentSchema = z.strictObject({
  platform: z.string().max(30),
  arch: z.string().max(20),
  node: z.string().max(30),
  runner: z.enum(['2.0', '2.1']),
  lowResource: z.boolean(),
  team: z.strictObject({ id: z.uuid(), slots: z.int().min(1).max(3) }).optional(),
  commit: z
    .string()
    .regex(/^[0-9a-f]{40}$/)
    .nullable(),
})
export type Environment = z.infer<typeof environmentSchema>
