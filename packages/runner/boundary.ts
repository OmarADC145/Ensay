import { request } from 'node:http'
import { createHash } from 'node:crypto'
import { pathSchema, type Target } from '../protocol/index.ts'

// No DNS resolution, proxy environment, request headers from Chromium, credentials,
// automatic redirects or automatic decompression on the application transport.
const marker = '/.well-known/ensay'
export const digest = (value: string) => createHash('sha256').update(value).digest('hex')
function read(port: number, path: string, limit: number, signal: AbortSignal) {
  return new Promise<{ status: number; body: Buffer; mime: string; policy?: string }>(
    (resolve, reject) => {
      const req = request(
        {
          hostname: '127.0.0.1',
          port,
          path,
          method: 'GET',
          agent: false,
          maxHeaderSize: 16384,
          headers: { Accept: '*/*', 'Accept-Encoding': 'identity' },
          signal: AbortSignal.any([signal, AbortSignal.timeout(3500)]),
        },
        (res) => {
          const status = res.statusCode ?? 0
          const bad = () => {
            reject(new Error('Response outside policy'))
            res.destroy()
          }
          res.on('error', reject)
          if (
            (status >= 300 && status < 400) ||
            status < 200 ||
            Number(res.headers['content-length']) > limit ||
            (res.headers['content-encoding'] && res.headers['content-encoding'] !== 'identity')
          )
            return bad()
          const chunks: Buffer[] = []
          let length = 0
          res.on('data', (chunk: Buffer) => {
            length += chunk.length
            if (length > limit) return bad()
            chunks.push(chunk)
          })
          res.on('end', () => {
            if (!res.complete) return bad()
            resolve({
              status,
              body: Buffer.concat(chunks),
              mime: res.headers['content-type'] ?? 'application/octet-stream',
              policy: res.headersDistinct['content-security-policy']?.join(', '),
            })
          })
        },
      )
      req.on('error', reject)
      req.on('upgrade', (_res, socket) => {
        socket.destroy()
        reject(new Error('No upgrades'))
      })
      req.end()
    },
  )
}
export async function checkOwner(target: Target, expected: string, signal: AbortSignal) {
  const proof = await read(target.port, marker, 128, signal)
  const value = proof.body.toString('utf8').trim()
  if (proof.status !== 200 || !/^[0-9a-f]{64}$/.test(value) || digest(value) !== expected)
    throw new Error('Invalid marker')
}
export const browserOrigin = 'https://ensay.invalid'
export function accepts(url: string, method: string) {
  try {
    const parsed = new URL(url)
    return (
      method === 'GET' &&
      parsed.origin === browserOrigin &&
      url === browserOrigin + parsed.pathname &&
      !parsed.username &&
      !parsed.password &&
      pathSchema.safeParse(parsed.pathname).success &&
      !parsed.pathname.split('/').some((s) => s.startsWith('.'))
    )
  } catch {
    return false
  }
}
export function transport(target: Target, signal: AbortSignal, low: boolean) {
  let requests = 0
  let bytes = 0
  let active = 0
  return async (url: string, method: string) => {
    if (!accepts(url, method) || ++requests > (low ? 32 : 64) || active >= 10)
      throw new Error('Outside policy')
    active++
    try {
      const result = await read(target.port, new URL(url).pathname, 2 * 1024 * 1024, signal)
      bytes += result.body.length
      if (bytes > (low ? 5 : 12) * 1024 * 1024) throw new Error('Budget reached')
      return result
    } finally {
      active--
    }
  }
}
