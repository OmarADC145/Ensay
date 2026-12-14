import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID, createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { checkout, type Run } from '../packages/protocol/index.ts'
import { gate, LabClient } from '../packages/cli/client.ts'
import {
  makeProof,
  proofSchema,
  verifyProof,
  redact,
  type Proof,
} from '../packages/evidence/index.ts'

const hash = (data: string | Buffer) => createHash('sha256').update(data).digest('hex')
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
)
const id = hash(png)
const fixture: Run = {
  version: 1,
  id: randomUUID(),
  projectId: randomUUID(),
  scenario: checkout,
  fixed: false,
  started: 100,
  duration: 8,
  status: 'failed',
  engine: 'journey',
  browser: 'fixture',
  events: [
    { ms: 1, kind: 'action', message: 'Open', step: 'visit', outcome: 'ok', shot: id },
    {
      ms: 2,
      kind: 'console',
      message: 'Authorization: Bearer do-not-keep',
      outcome: 'error',
      shot: id,
    },
  ],
  findings: [
    {
      id: 'fixture',
      engine: 'Integrity',
      title: 'Test report',
      detail: 'session_id=do-not-keep',
      severity: 'high',
      event: 1,
      advice: 'Inspect',
    },
  ],
  samples: [{ ms: 3, latency: 1.2, ok: true }],
}
const data = makeProof(fixture, () => png)
const alter = (edit: (obj: Proof) => void) => {
  const obj = verifyProof(data)
  edit(obj)
  obj.sha256 = hash(JSON.stringify(obj.manifest))
  return Buffer.from(JSON.stringify(obj))
}

test('capsules remove common secrets, deduplicate pixels and preserve reproducible steps', () => {
  assert(!data.includes('do-not-keep'))
  assert(fixture.events[1].message.includes('do-not-keep'))
  const { manifest, sha256 } = verifyProof(data)
  assert.equal(manifest.images.length, 1)
  assert.equal(manifest.images[0].sha256, id)
  assert.equal(hash(JSON.stringify(manifest)), sha256)
  assert.deepEqual(manifest.run.scenario, checkout)
  assert.deepEqual(manifest.run.samples, fixture.samples)
  assert.deepEqual(
    makeProof(manifest.run, () => png),
    data,
  )
})

test('header, URL and token patterns are scrubbed before export', () => {
  for (const input of [
    'cookie: key=private',
    '"cookie":"private"',
    'Set-Cookie: key=private',
    'Bearer private',
    'http://user:private@example.org/',
    '/cart?email=private',
    'password = private',
    'api_key: private',
    '"access_token":"private"',
    'ghp_private',
    'sk-private',
    'eyJabc.private.sig',
  ])
    assert(!redact(input).includes('private'))
})

test('invalid references, unfinished runs and paths fail before image lookup', () => {
  let reads = 0
  const get = () => {
    reads++
    return png
  }
  assert.throws(() => makeProof({ ...fixture, status: 'running' }, get))
  assert.throws(() =>
    makeProof(
      { ...fixture, events: [{ ...fixture.events[0], shot: '../secret' }], findings: [] },
      get,
    ),
  )
  assert.throws(() =>
    makeProof({ ...fixture, findings: [{ ...fixture.findings[0], event: 2 }] }, get),
  )
  assert.equal(reads, 0)
  assert.throws(() => makeProof(fixture, () => Buffer.from('corrupt')), /digest/)
})

test('capsules reject modified manifests, duplicated JSON keys and unknown fields', () => {
  assert.throws(
    () => verifyProof(Buffer.from(data.toString().replace('"failed"', '"passed"'))),
    /checksum/,
  )
  assert.throws(
    () =>
      verifyProof(Buffer.from(data.toString().replace('"version":1', '"version":1,"version":1'))),
    /encoding/,
  )
  assert.throws(
    () =>
      verifyProof(
        alter((x) => {
          Object.assign(x.manifest.run.scenario, { url: 'http://example.invalid' })
        }),
      ),
    /schema/,
  )
  assert.throws(
    () =>
      verifyProof(
        alter((x) => {
          Object.assign(x.manifest, { version: 2 })
        }),
      ),
    /schema/,
  )
  assert.throws(
    () =>
      verifyProof(
        alter((x) => {
          x.manifest.run.events[0].shot = '../../data'
        }),
      ),
    /schema/,
  )
  assert.throws(
    () =>
      verifyProof(
        alter((x) => {
          x.manifest.run.scenario.steps = Array(17).fill('visit')
        }),
      ),
    /schema/,
  )
})

test('a recomputed outer digest cannot hide corrupt, omitted or duplicate screenshot references', () => {
  assert.throws(
    () =>
      verifyProof(
        alter((x) => {
          x.manifest.images[0].png = 'AAAA'
        }),
      ),
    /digest/,
  )
  assert.throws(
    () =>
      verifyProof(
        alter((x) => {
          x.manifest.images[0].png += '!'
        }),
      ),
    /base64/,
  )
  assert.throws(
    () =>
      verifyProof(
        alter((x) => {
          x.manifest.images = []
        }),
      ),
    /Missing/,
  )
  assert.throws(
    () =>
      verifyProof(
        alter((x) => {
          x.manifest.images.push(x.manifest.images[0])
        }),
      ),
    /Unexpected/,
  )
})

test('unsupported archives and over-budget proofs fail closed', () => {
  assert.throws(() => verifyProof(Buffer.from([0x50, 0x4b, 0x03, 0x04])), /JSON/)
  assert.throws(() => verifyProof(Buffer.from('['.repeat(20) + ']'.repeat(20))), /limits/)
  assert.throws(() => verifyProof(Buffer.from('0,'.repeat(48001))), /limits/)
  assert.throws(() => verifyProof(Buffer.alloc(24 * 1024 * 1024 + 1)), /large/)
})

test('portable metadata schema stays available for offline consumers', () => {
  const schema = proofSchema()
  assert.equal(schema.additionalProperties, false)
  assert.deepEqual(schema.required, ['manifest', 'sha256'])
})

test('CLI checks a proof offline and exits nonzero for corruption', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'ensay-proof-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, 'example.proof')
  const verify = () =>
    spawnSync(process.execPath, ['packages/cli/index.ts', 'verify', path], {
      encoding: 'utf-8',
      env: { ...process.env, ENSAY_PORT: 'bad' },
    })
  writeFileSync(path, data)
  const result = verify()
  assert.equal(result.status, 0, result.stderr)
  assert.equal(JSON.parse(result.stdout).id, fixture.id)
  writeFileSync(path, '{}')
  assert.equal(verify().status, 1)
})

test('the CLI cannot select a destination outside numeric loopback', () => {
  for (const port of ['0', '-1', '65536', '1@other', '//other', 'remote.example', '1/../2', '01'])
    assert.throws(() => new LabClient(port))
  assert.equal(new LabClient('4455').url, 'http://127.0.0.1:4455')
})

test('release gate fails on incomplete runs, high findings, errors and uncertain budgets', () => {
  const clean: Run = { ...fixture, status: 'passed', findings: [], events: [] }
  assert(gate(clean, 2).passed)
  assert(!gate(fixture).passed)
  assert(!gate({ ...clean, status: 'inconclusive' }).passed)
  assert(!gate({ ...clean, status: 'cancelled' }).passed)
  assert(!gate({ ...clean, findings: fixture.findings }).passed)
  assert(!gate({ ...clean, samples: [{ ms: 1, latency: 0.5, ok: false }] }).passed)
  assert(!gate({ ...clean, samples: [] }, 3).passed)
  assert(!gate(clean, 1.1).passed)
  const samples = Array.from({ length: 20 }, (_, i) => ({ ms: i, latency: i + 1, ok: true }))
  assert.equal(gate({ ...clean, samples }).p95ms, 19)
})

test('MCP exposes one pinned proof without arbitrary text, tools or file reads', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ensay-mcp-'))
  try {
    const file = join(dir, 'check.proof')
    const command = (input: string) =>
      spawnSync(process.execPath, ['packages/cli/proof-mcp.ts', file], {
        input,
        encoding: 'utf-8',
        timeout: 8000,
      })
    writeFileSync(file, data)
    const frames = [
      { id: 1, method: 'resources/list' },
      {
        id: 2,
        method: 'initialize',
        params: {
          protocolVersion: '2025-11-25',
          clientInfo: { name: 'test', version: '1' },
          capabilities: {},
        },
      },
      { method: 'notifications/initialized' },
      { id: 3, method: 'resources/list' },
      { id: 4, method: 'resources/read', params: { uri: 'ensay://proof/summary' } },
      { id: 5, method: 'resources/read', params: { uri: 'file:///not-allowed' } },
      { id: 6, method: 'tools/call' },
    ]
    const result = command(
      frames.map((message) => JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n').join(''),
    )
    assert.equal(result.status, 0)
    const replies = result.stdout
      .trim()
      .split('\n')
      .map((s) => JSON.parse(s))
    assert.equal(replies.length, 6)
    assert.equal(replies[0].error.code, -32600)
    assert.equal(replies[1].result.protocolVersion, '2025-11-25')
    assert.equal(replies[2].result.resources.length, 1)
    const summary = JSON.parse(replies[3].result.contents[0].text)
    assert.equal(summary.sha256, verifyProof(data).sha256)
    assert.equal(summary.findings[0].event, 1)
    assert.doesNotMatch(result.stdout, /Test report|checkout flow|redacted|Inspect|base64/i)
    assert.equal(replies[4].error.code, -32002)
    assert.equal(replies[5].error.code, -32601)
    assert.equal(command('a'.repeat(65537)).status, 1)
    writeFileSync(file, '{}')
    assert.equal(command('').status, 1)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
