import { Resolver } from 'node:dns/promises'
import https from 'node:https'
import { isIPv4 } from 'node:net'
import type { IncomingMessage } from 'node:http'

// Public inspection is a separate transport. Never pass one of these URLs to a browser.
export class InspectionError extends Error {}
const domain = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/
const internal =
  /(?:^|\.)(?:internal|localhost|local|lan|home|corp|onion|invalid|test|example|arpa|alt|localdomain|private)$/
const deniedPath =
  /(?:^|[/._-])(?:admin|login|logout|logoff|signout|signin|auth|oauth|cart|checkout|account|orders?|password|reset|verify|delete|remove|unsubscribe|subscribe|activate|confirm|add|update|callback|payment|session|token|webhooks?|wp-admin|wp-login)(?:[/._-]|$)/i
function checkHost(host: string) {
  if (!domain.test(host) || internal.test(host))
    throw new InspectionError(
      'Use a public domain name. Local addresses belong in Advanced connections.',
    )
}
export function website(raw: string): URL {
  const value = raw.trim()
  if (
    !value ||
    value.length > 1024 ||
    /[^!-~]|[\\@?#%]/.test(value) ||
    /\/(?:[.]{1,2})(?:\/|$)/.test(value)
  )
    throw new InspectionError(
      'Paste a public HTTPS page without credentials, query parameters, encoded characters or fragments.',
    )
  const text = /^https:\/\//i.test(value) ? value : 'https://' + value
  if (!/^https:\/\/[a-z0-9.-]+(?::443)?(?:\/|$)/i.test(text))
    throw new InspectionError('Use an HTTPS address on the standard port (443).')
  let url: URL
  try {
    url = new URL(text)
  } catch {
    throw new InspectionError('Enter a valid website address.')
  }
  checkHost(url.hostname)
  if (
    !/^\/[a-zA-Z0-9._~/-]*$/.test(url.pathname) ||
    url.pathname.includes('//') ||
    deniedPath.test(url.pathname)
  )
    throw new InspectionError(
      'Use a public content page, such as the storefront home or a product page.',
    )
  return url
}
export function routable(ip: string) {
  if (!isIPv4(ip)) return false
  const [a, b, c] = ip.split('.').map(Number)
  return !(
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 &&
      (b === 168 ||
        (b === 0 && (c === 0 || c === 2)) ||
        (b === 88 && c === 99) ||
        (b === 31 && c === 196) ||
        (b === 52 && c === 193) ||
        (b === 175 && c === 48))) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
    (a === 203 && b === 0 && c === 113)
  )
}
async function dns<T>(signal: AbortSignal, query: (resolver: Resolver) => Promise<T>) {
  signal.throwIfAborted()
  const resolver = new Resolver({ timeout: 2200, tries: 1 })
  const cancel = () => resolver.cancel()
  signal.addEventListener('abort', cancel, { once: true })
  try {
    return await query(resolver)
  } finally {
    signal.removeEventListener('abort', cancel)
  }
}
export async function publicAddress(host: string, signal: AbortSignal) {
  checkHost(host)
  const answers = await dns(signal, (r) => r.resolve4(host + '.')).catch(() => {
    throw new InspectionError(
      'Could not resolve a public IPv4 address. Check the domain and DNS connection.',
    )
  })
  if (!answers.length || answers.some((ip) => !routable(ip)))
    throw new InspectionError('Destination blocked. All IPv4 answers must be public.')
  return answers[0]
}
export async function verifyText(host: string, value: string, signal: AbortSignal) {
  checkHost(host)
  const records = await dns(signal, (r) => r.resolveTxt('_ensay.' + host + '.')).catch(() => {
    throw new InspectionError(
      'TXT record unavailable. Confirm the record name and allow time for DNS propagation.',
    )
  })
  return records.some((parts) => parts.join('') === value)
}
type Purpose = 'page' | 'style' | 'link' | 'json'
export type Reply = {
  status: number
  body: string
  type: string
  bytes: number
  headersMs: number
  durationMs: number
  location?: string
}
async function download(url: URL, kind: Purpose, signal: AbortSignal): Promise<Reply> {
  const started = performance.now()
  const address = await publicAddress(url.hostname, signal)
  signal.throwIfAborted()
  const max = kind === 'style' ? 256 * 1024 : kind === 'json' ? 512 * 1024 : 2 * 1024 * 1024
  return new Promise((resolve, reject) => {
    // Connect to the validated address directly. Preserve the original TLS identity and Host.
    const req = https.request(
      {
        hostname: address,
        port: 443,
        servername: url.hostname,
        rejectUnauthorized: true,
        agent: false,
        family: 4,
        method: kind === 'link' ? 'HEAD' : 'GET',
        path: url.pathname + url.search,
        headers: {
          Host: url.hostname,
          Accept:
            kind === 'json' ? 'application/json' : kind === 'style' ? 'text/css' : 'text/html',
          'Accept-Encoding': 'identity',
          'User-Agent': 'ENSAY-Connect/1 (single page inspection)',
        },
        maxHeaderSize: 16384,
        signal: AbortSignal.any([signal, AbortSignal.timeout(7500)]),
      },
      (res: IncomingMessage) => {
        const headersMs = Math.round(performance.now() - started)
        const status = res.statusCode ?? 0
        const type = (res.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase()
        const chunks: Buffer[] = []
        let bytes = 0
        const finish = () =>
          resolve({
            status,
            body: Buffer.concat(chunks).toString('utf8'),
            bytes,
            type,
            headersMs,
            durationMs: Math.round(performance.now() - started),
            location: res.headers.location,
          })
        res.once('error', reject)
        if (kind === 'link' || status < 200 || status >= 300) {
          finish()
          res.destroy()
          return
        }
        if (
          Number(res.headers['content-length']) > max ||
          (res.headers['content-encoding'] ?? 'identity') !== 'identity'
        ) {
          reject(
            new InspectionError(
              'Response exceeds the inspection budget or uses unsupported compression.',
            ),
          )
          res.destroy()
          return
        }
        res.on('data', (chunk: Buffer) => {
          bytes += chunk.length
          if (bytes > max) {
            reject(new InspectionError('Response exceeds the inspection size limit.'))
            res.destroy()
            return
          }
          chunks.push(chunk)
        })
        res.once('end', () => {
          if (res.complete) finish()
          else reject(new InspectionError('Incomplete response.'))
        })
      },
    )
    req.once('upgrade', (_, socket) => {
      socket.destroy()
      reject(new InspectionError('Protocol upgrades are blocked.'))
    })
    req.once('error', reject)
    req.end()
  })
}
export function pageTransport(signal: AbortSignal) {
  let calls = 0
  const request = async (url: URL, kind: Purpose) => {
    signal.throwIfAborted()
    if (++calls > 9) throw new InspectionError('Request budget reached.')
    return download(url, kind, signal)
  }
  return {
    get calls() {
      return calls
    },
    async document(raw: string, json: boolean) {
      let url = website(raw)
      const base = url.hostname.replace(/^www\./, '')
      for (let hop = 0; ; hop++) {
        const reply = await request(url, json ? 'json' : 'page')
        if (![301, 302, 303, 307, 308].includes(reply.status)) return { url, reply, redirects: hop }
        if (!reply.location || hop === 2)
          throw new InspectionError('Redirect limit reached. Paste the final public address.')
        let next: URL
        try {
          next = website(new URL(reply.location, url).href)
        } catch {
          throw new InspectionError(
            'Redirect blocked. The destination may require a password, sign-in or unsupported address. Paste the final public HTTPS page.',
          )
        }
        if (next.hostname !== base && next.hostname !== 'www.' + base)
          throw new InspectionError(
            'Redirect to another domain stopped. Open the site yourself and paste its final public URL.',
          )
        url = next
      }
    },
    async asset(page: URL, path: string, kind: 'style' | 'link') {
      const url = new URL(path, page)
      if (
        kind === 'style' &&
        (!/\.css$/i.test(url.pathname) || !/^(?:\?v=[0-9]{1,30})?$/.test(url.search))
      )
        throw new InspectionError('Unsupported stylesheet.')
      const clean = website(kind === 'style' ? url.origin + url.pathname : url.href)
      if (
        clean.origin !== page.origin ||
        url.username ||
        url.password ||
        url.hash ||
        url.protocol !== 'https:'
      )
        throw new InspectionError('Only same-origin assets are eligible.')
      return request(url, kind)
    },
  }
}
