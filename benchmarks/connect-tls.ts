// Optional transport check. OpenSSL generates a short-lived identity inside a private temp directory.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { Resolver } from 'node:dns/promises'
import { once } from 'node:events'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import https, { type RequestOptions } from 'node:https'
import type { IncomingMessage } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { pageTransport } from '../packages/runner/public-https.ts'

test('Connect preserves TLS identity on a pinned socket and rejects a mismatched certificate', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'ensay-transport-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const host = 'store.example.org'
  execFileSync(
    'openssl',
    [
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-days',
      '1',
      '-keyout',
      'key.pem',
      '-out',
      'cert.pem',
      '-subj',
      '/CN=' + host,
      '-addext',
      'subjectAltName=DNS:' + host,
    ],
    { cwd: root, stdio: 'pipe' },
  )
  const cert = await readFile(join(root, 'cert.pem'))
  const seen: string[] = []
  const fixture = https.createServer(
    { cert, key: await readFile(join(root, 'key.pem')) },
    (req, res) => {
      assert.equal(req.headers.host, host)
      assert.equal(req.headers.cookie, undefined)
      assert.equal(req.headers.authorization, undefined)
      seen.push(req.method + ' ' + req.url)
      if (req.url === '/') {
        res.writeHead(302, { Location: '/pages/sample', 'Set-Cookie': 'demo=1' })
      } else {
        res.writeHead(200, { 'Content-Type': 'text/html' })
        res.write('<main>')
        res.write('Fixture</main>')
      }
      res.end()
    },
  )
  fixture.listen(0, '127.0.0.1')
  await once(fixture, 'listening')
  t.after(() => new Promise<void>((resolve) => fixture.close(() => resolve())))
  const address = fixture.address()
  assert.ok(address && typeof address === 'object')
  const port = address.port
  const request = https.request
  // Substitute only DNS, the dial destination and the fixture CA, in this test process.
  t.mock.method(Resolver.prototype, 'resolve4', async () => ['93.184.216.34'])
  t.mock.method(
    https,
    'request',
    (options: RequestOptions, callback: (res: IncomingMessage) => void) => {
      assert.equal(options.hostname, '93.184.216.34')
      assert.equal(options.port, 443)
      assert.equal(options.servername, (options.headers as { Host: string }).Host)
      assert.equal(options.rejectUnauthorized, true)
      return request({ ...options, hostname: '127.0.0.1', port, ca: cert }, callback)
    },
  )
  const transport = pageTransport(AbortSignal.timeout(10000))
  const result = await transport.document(host, false)
  assert.equal(result.redirects, 1)
  assert.equal(result.reply.body, '<main>Fixture</main>')
  assert.equal((await transport.asset(result.url, '/about', 'link')).status, 200)
  await assert.rejects(transport.document('different.example.org', false), {
    code: 'ERR_TLS_CERT_ALTNAME_INVALID',
  })
  assert.deepEqual(seen, ['GET /', 'GET /pages/sample', 'HEAD /about'])
})
