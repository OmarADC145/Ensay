import { z } from 'zod'
export const targetSchema = z.strictObject({
  port: z.int().min(1024).max(65535),
  revision: z.string().regex(/^[A-Za-z0-9_.-]{1,40}$/),
  screenshots: z.boolean(),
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
export const actionSchema = z.discriminatedUnion('op', [
  z.strictObject({ ...nodeId, op: z.literal('visit'), path: pathSchema }),
  z.strictObject({ ...nodeId, op: z.literal('reload') }),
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
  })
  .superRefine(({ nodes }, ctx) => {
    if (nodes[0]?.op !== 'visit') ctx.addIssue({ code: 'custom', message: 'Start with a visit.' })
    if (!['visible', 'contains'].includes(nodes.at(-1)?.op || ''))
      ctx.addIssue({ code: 'custom', message: 'End with a required assertion.' })
    if (new Set(nodes.map((n) => n.id)).size !== nodes.length)
      ctx.addIssue({ code: 'custom', message: 'Node IDs must be unique.' })
    if (nodes.reduce((sum, n) => sum + (n.op === 'click' ? n.repeat : 1), 0) > 20)
      ctx.addIssue({ code: 'custom', message: 'Limit actions to 20.' })
    if (nodes.some((n, i) => n.op === 'ifVisible' && i + n.skip >= nodes.length - 1))
      ctx.addIssue({ code: 'custom', message: 'Branches must preserve the last assertion.' })
  })
export type Flow = z.infer<typeof flowSchema>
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
  runner: z.literal('2.0'),
  lowResource: z.boolean(),
  commit: z
    .string()
    .regex(/^[0-9a-f]{40}$/)
    .nullable(),
})
export type Environment = z.infer<typeof environmentSchema>
