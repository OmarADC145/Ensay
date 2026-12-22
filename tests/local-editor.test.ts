import assert from 'node:assert/strict'
import { test } from 'node:test'
import { defaultFlow } from '../packages/protocol/local.ts'
import {
  createNode,
  importFlow,
  localTarget,
  reorder,
  validate,
} from '../apps/dashboard/local-edit.ts'

test('connection form accepts only explicit loopback HTTP with an allowed high port', () => {
  for (const host of ['localhost', '127.0.0.1']) {
    assert.deepEqual(localTarget('http://' + host + ':4173/', 'v2.1', false), {
      port: 4173,
      revision: 'v2.1',
      screenshots: false,
    })
  }
  for (const address of [
    'http://localhost',
    'http://localhost:1023',
    'http://127.0.0.1:65536',
    'http://127.0.0.1:11434',
    'http://[::1]:4173',
    'http://localhost:4173/private',
    'http://localhost.example:4173',
    'http://localhost:4173?x',
    'http://localhost:4173#x',
    'http://127.1:4173',
    'https://localhost:4173',
    'http://test@localhost:4173',
    'http://localhost:04173',
  ])
    assert.equal(localTarget(address, 'v1', false), undefined)
  assert.equal(localTarget('http://localhost:4173', 'x?q', true), undefined)
})
test('moving local nodes preserves identity and protects the first and last positions', () => {
  const { nodes } = defaultFlow
  const moved = reorder(nodes, 2, 1)
  assert.equal(moved[1], nodes[2])
  assert.equal(moved[2], nodes[1])
  for (const [i, j] of [
    [0, 1],
    [2, 4],
    [4, 2],
    [1, 0],
    [1, -1],
    [1, NaN],
  ])
    assert.equal(reorder(nodes, i, j), nodes)
  const branch = createNode(nodes, 'ifVisible')
  assert.equal(createNode([...nodes, branch], 'ifVisible').id, 'branch-2')
  assert.ok(
    validate({ ...defaultFlow, nodes: [...nodes.slice(0, 2), branch, ...nodes.slice(2)] }).valid,
  )
  assert.ok(
    validate({ ...defaultFlow, nodes: [...nodes.slice(0, -1), branch, nodes.at(-1)!] }).error,
  )
  assert.ok(validate({ ...defaultFlow, patience: 10000 }).error)
})
test('local scenario imports cannot introduce authority, invalid bytes or large documents', async () => {
  const file = (v: unknown) => new Blob([JSON.stringify(v)])
  assert.deepEqual(await importFlow(file(defaultFlow)), defaultFlow)
  await assert.rejects(importFlow(file({ ...defaultFlow, port: 4173 })))
  await assert.rejects(importFlow(file({ ...defaultFlow, nodes: [{ op: 'eval' }] })))
  await assert.rejects(importFlow(new Blob([new Uint8Array([255, 254, 1])])))
  await assert.rejects(
    importFlow({
      size: 16385,
      arrayBuffer() {
        throw Error('should not read')
      },
    }),
    /16 KiB/,
  )
})

test('reject ambiguous responses, duplicate choices and unsupported mock routes', async () => {
  const { flowSchema, outsideScope } = await import('../packages/protocol/local.ts')
  const start = defaultFlow.nodes[0]
  const response = {
    op: 'response',
    id: 'loaded',
    method: 'GET',
    status: 200,
    path: '/api/profile',
  }
  const flow = (...nodes: unknown[]) => ({ ...defaultFlow, nodes: [start, ...nodes] })
  assert(!flowSchema.safeParse(flow(response, { ...response, id: 'again' })).success)
  assert(
    !flowSchema.safeParse(
      flow({ op: 'choose', id: 'choice', testId: 'ok', alternative: 'ok' }, response),
    ).success,
  )
  for (const path of ['/api/profile', '/__ensay/other']) {
    assert(
      outsideScope(flowSchema.parse(flow({ ...response, path, method: 'POST' })), {
        scope: 'disposable',
      }),
    )
  }
  const simulated = flowSchema.parse(flow({ ...response, path: '/__ensay/notes' }))
  assert(outsideScope(simulated, { scope: 'interact' }))
  assert(!outsideScope(simulated, { scope: 'disposable' }))
})
