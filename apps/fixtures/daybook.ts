import { once } from 'node:events'
import { createServer } from 'node:http'
import { readFileSync, readdirSync } from 'node:fs'
import { createInterface } from 'node:readline/promises'

export async function startDaybook(marker: string, revision: 'original' | 'patched', port = 0) {
  if (
    !/^[a-f0-9]{64}$/.test(marker) ||
    !['original', 'patched'].includes(revision) ||
    !Number.isInteger(port) ||
    port < 0 ||
    port > 65535 ||
    (port !== 0 && port < 1024)
  )
    throw Error('Invalid marker, revision or port.')
  const path = new URL('./desk/dist/', import.meta.url)
  const index = readFileSync(new URL('index.html', path))
  const files = new Map<string, Buffer>()
  for (const file of readdirSync(new URL('assets/', path))) {
    if (/^[\w.-]+\.(js|css)$/.test(file))
      files.set('/assets/' + file, readFileSync(new URL('assets/' + file, path)))
  }
  let writes = 0
  const server = createServer((req, res) => {
    const url = req.url ?? ''
    res.setHeader('Cache-Control', 'no-store')
    if (req.method !== 'GET') {
      writes++
      res.writeHead(405).end()
      return
    }
    if (url === '/.well-known/ensay') {
      res.writeHead(200, { 'Content-Type': 'text/plain' }).end(marker)
      return
    }
    if (url === '/' || url === '/desk') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(index)
      return
    }
    if (url === '/api/config') {
      res
        .writeHead(200, { 'Content-Type': 'application/json' })
        .end(JSON.stringify({ sync: revision === 'patched' }))
      return
    }
    if (files.has(url)) {
      res
        .writeHead(200, { 'Content-Type': url.endsWith('.js') ? 'text/javascript' : 'text/css' })
        .end(files.get(url))
      return
    }
    res.writeHead(404).end()
  })
  server.listen(port, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw Error()
  return {
    port: address.port,
    get writes() {
      return writes
    },
    async close() {
      if (!server.listening) return
      const closed = once(server, 'close')
      server.close()
      server.closeAllConnections()
      await closed
    },
  }
}
if (import.meta.main) {
  const input = createInterface({ input: process.stdin, output: process.stderr })
  const token = await input.question('Paste the private marker: ').finally(() => input.close())
  const app = await startDaybook(
    token.trim(),
    process.argv[2] as 'original' | 'patched',
    Number(process.argv[3] ?? 4175),
  )
  console.log('Daybook at http://127.0.0.1:' + app.port + ' · connect with disposable simulation')
  process.once('SIGINT', () => void app.close())
  process.once('SIGTERM', () => void app.close())
}
