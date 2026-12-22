import type { IncomingMessage, ServerResponse } from 'node:http'
import { readFileSync, lstatSync } from 'node:fs'
import { extname, join } from 'node:path'
import { z } from 'zod'

export class RequestError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export function respond(res: ServerResponse, data: unknown, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(data))
}

export function previewHost(port: number) {
  const host = process.env.ENSAY_PREVIEW_HOST
  if (!host || port !== 3000) return undefined
  if (!/^[a-z0-9-]+--3000--preview\.chatgpt\.site$/.test(host)) {
    throw new Error('Invalid ENSAY_PREVIEW_HOST. Use the exact port 3000 Cloud preview hostname.')
  }
  return host
}

export function protect(
  req: IncomingMessage,
  res: ServerResponse,
  port: number,
  preview?: string,
  nonce?: string,
) {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'none'",
      "base-uri 'none'",
      "frame-ancestors 'none'",
      "form-action 'none'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "font-src 'self'",
      "img-src 'self' data: blob:",
      "connect-src 'self'",
    ].join('; '),
  )
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  const { host, origin } = req.headers
  const cloud = !!preview && host === preview
  const local = host === '127.0.0.1:' + port || host === 'localhost:' + port
  if (nonce !== undefined) {
    if (
      host !== 'ensay.invalid' ||
      req.headers['x-ensay-window'] !== nonce ||
      req.socket.remoteAddress
    )
      throw new RequestError(403, 'Unauthorized window.')
  } else if (!cloud && (!local || req.socket.remoteAddress !== '127.0.0.1')) {
    throw new RequestError(403, 'Unknown host.')
  }
  if (origin !== undefined && origin !== (cloud || nonce ? 'https://' : 'http://') + host) {
    throw new RequestError(403, 'Cross-origin requests are disabled.')
  }
  const path = req.url ?? ''
  if (
    !/^\/[a-zA-Z0-9._/-]*(?:\?[^#]*)?$/.test(path) ||
    path.includes('..') ||
    path.includes('//')
  ) {
    throw new RequestError(400, 'Invalid path.')
  }
  const route = path.split('?')[0]!
  if (route.startsWith('/api/')) {
    const site = req.headers['sec-fetch-site']
    if (site && site !== 'same-origin' && site !== 'none') {
      throw new RequestError(403, 'Open ENSAY directly to access local data.')
    }
    const direct =
      req.method === 'GET' &&
      (route === '/api/events' ||
        /^\/api\/(shots\/[a-f0-9]{64}|runs\/[a-f0-9-]{36}\/proof)$/.test(route))
    if (!direct && req.headers['x-ensay'] !== '1') {
      throw new RequestError(403, 'Missing X-Ensay request header.')
    }
  }
  return route
}

export async function parse<T>(req: IncomingMessage, schema: z.ZodType<T>): Promise<T> {
  if (
    req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json' ||
    req.headers['content-encoding']
  ) {
    throw new RequestError(415, 'Expected uncompressed JSON.')
  }
  const limit = 64 * 1024
  const body: Buffer[] = []
  let size = 0
  if (Number(req.headers['content-length']) > limit)
    throw new RequestError(413, 'Payload exceeds 64 KiB.')
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length
    if (size > limit) throw new RequestError(413, 'Payload exceeds 64 KiB.')
    body.push(chunk)
  }
  let data: unknown
  try {
    data = JSON.parse(Buffer.concat(body).toString('utf8'))
  } catch {
    throw new RequestError(400, 'Malformed JSON.')
  }
  const result = schema.safeParse(data)
  if (!result.success) {
    const key = result.error.issues[0]?.path[0]
    throw new RequestError(400, key ? 'Invalid ' + String(key) + '.' : 'Invalid request fields.')
  }
  return result.data
}

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
}
export function serveUI(res: ServerResponse, path: string) {
  if (/^\/[a-zA-Z0-9_/-]*$/.test(path)) path = '/index.html'
  const mime = types[extname(path)]
  if (!mime || !/^\/(assets\/)?[\w.-]+$/.test(path)) throw new RequestError(404, 'Asset not found.')
  const file = join(import.meta.dirname, '../dashboard/dist', path)
  if (!lstatSync(file, { throwIfNoEntry: false })?.isFile()) {
    if (path === '/index.html') throw new RequestError(503, 'Dashboard missing. Run npm run build.')
    throw new RequestError(404, 'Asset not found.')
  }
  const bytes = readFileSync(file)
  res.writeHead(200, { 'Content-Type': mime })
  res.end(bytes)
}
