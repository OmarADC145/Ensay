import { request, type ClientRequest } from 'node:http'
import { join } from 'node:path'
import { randomUUID, randomBytes } from 'node:crypto'
import { tmpdir } from 'node:os'
import type { Page, Route } from 'playwright'

export const desktopOrigin = 'https://ensay.invalid'
export function windowPipe() {
  const name = 'ensay-' + randomUUID()
  return {
    path: process.platform === 'win32' ? '\\\\.\\pipe\\' + name : join(tmpdir(), name + '.sock'),
    nonce: randomBytes(32).toString('hex'),
    notify: (_id?: string) => {},
  }
}
export type WindowPipe = ReturnType<typeof windowPipe>

async function transfer(page: Page, req: ClientRequest, id: string, size: number) {
  const step = 512 * 1024
  for (let offset = 0; offset < size; offset += step) {
    if (req.destroyed || !page.url().startsWith(desktopOrigin + '/')) throw Error('Window closed')
    const encoded = await page.evaluate(
      async ({ id, offset, step, size }) => {
        const data = window.ensayUploads?.get(id)
        if (!data || data.size !== size) throw Error('File selection expired')
        const piece = data.slice(offset, offset + step)
        return new Promise<string>((resolve, reject) => {
          const r = new FileReader()
          r.onload = () => resolve(String(r.result).split(',')[1])
          r.onerror = () => reject(Error('File unreadable'))
          r.readAsDataURL(piece)
        })
      },
      { id, offset, step, size },
    )
    const bytes = Buffer.from(encoded, 'base64')
    if (bytes.length !== Math.min(size - offset, step)) throw Error('Incomplete file')
    await new Promise<void>((resolve, reject) =>
      req.write(bytes, (err) => (err ? reject(err) : resolve())),
    )
  }
  req.end()
}

const limits = new Map([
  ['/api/connect/archive', 5],
  ['/api/inspect-proof', 24],
  ['/api/update/stage', 700],
])
async function relay(route: Route, page: Page, pipe: WindowPipe) {
  const incoming = route.request()
  const url = new URL(incoming.url())
  const method = incoming.method()
  if (
    url.origin !== desktopOrigin ||
    url.username ||
    url.password ||
    url.search ||
    url.pathname === '/api/events' ||
    incoming.frame() !== page.mainFrame() ||
    !['GET', 'POST', 'PATCH', 'DELETE'].includes(method)
  )
    return route.abort()
  const src = await incoming.allHeaders()
  if (src.origin && src.origin !== desktopOrigin) return route.abort()
  const headers: Record<string, string> = {
    host: url.host,
    'x-ensay-window': pipe.nonce,
    connection: 'close',
  }
  for (const key of [
    'content-type',
    'x-ensay',
    'origin',
    'sec-fetch-site',
    'x-inspection-id',
    'x-ensay-pace',
  ]) {
    if (src[key]) headers[key] = src[key]
  }
  const file = src['x-ensay-upload']
  const body = incoming.postDataBuffer()
  const size = file ? Number(src['x-ensay-size']) : (body?.length ?? 0)
  if (
    file &&
    (method !== 'POST' ||
      !limits.has(url.pathname) ||
      !Number.isSafeInteger(size) ||
      size < 0 ||
      size > limits.get(url.pathname)! * 1048576 ||
      !/^[a-f0-9-]{36}$/.test(file))
  )
    return route.abort()
  if (!file && size > 65536) return route.abort()
  if (method !== 'GET') headers['content-length'] = String(size)
  // No URL-derived socket, DNS resolution, redirect or forwarded authentication.
  const data = await new Promise<{ status: number; body: Buffer; headers: Record<string, string> }>(
    (resolve, reject) => {
      const req = request(
        {
          socketPath: pipe.path,
          path: url.pathname,
          method,
          headers,
          agent: false,
          timeout: 310000,
        },
        (res) => {
          const chunks: Buffer[] = []
          let total = 0
          res.on('data', (c: Buffer) => {
            total += c.length
            if (total > 64 * 1048576) return res.destroy(Error('Response too large'))
            chunks.push(c)
          })
          res.on('error', reject)
          res.on('end', () => {
            const safe: Record<string, string> = {}
            for (const [k, v] of Object.entries(res.headers))
              if (
                typeof v === 'string' &&
                !['connection', 'keep-alive', 'transfer-encoding', 'content-length'].includes(k)
              )
                safe[k] = v
            resolve({ status: res.statusCode ?? 500, headers: safe, body: Buffer.concat(chunks) })
          })
        },
      )
      req.on('error', reject)
      req.on('timeout', () => req.destroy(Error('Request expired')))
      if (file)
        void transfer(page, req, file, size).catch(() => req.destroy(Error('Transfer stopped')))
      else req.end(body ?? undefined)
    },
  )
  await route.fulfill(data)
}

export async function attachWindow(page: Page, pipe: WindowPipe) {
  const context = page.context()
  await context.routeWebSocket('**/*', (socket) => socket.close())
  await context.route('**/*', (route) =>
    relay(route, page, pipe).catch(() => route.abort().catch(() => {})),
  )
  context.on('page', (other) => {
    if (other !== page) void other.close().catch(() => {})
  })
  pipe.notify = (id) => {
    if (page.url().startsWith(desktopOrigin + '/'))
      void page
        .evaluate(
          (data) => window.dispatchEvent(new CustomEvent('ensay-state', { detail: data })),
          id ? 'run:' + id : 'update',
        )
        .catch(() => {})
  }
  await page.goto(desktopOrigin)
}
