import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { readFileSync } from 'node:fs'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'

const labs = new Set<string>()
export function ownsLab(url: string) {
  return labs.has(url)
}

const files: [string, string, string][] = [
  ['/', 'index.html', 'text/html; charset=utf-8'],
  ['/store.js', 'store.js', 'text/javascript; charset=utf-8'],
  ['/store.css', 'store.css', 'text/css; charset=utf-8'],
  ['/orbit.svg', 'orbit.svg', 'image/svg+xml'],
  [
    '/inter.woff2',
    import.meta.resolve('@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'),
    'font/woff2',
  ],
]
const assets = new Map(
  files.map(([path, file, type]): [string, { bytes: Buffer; type: string }] => [
    path,
    { bytes: readFileSync(new URL(file, import.meta.url)), type },
  ]),
)

export const policy =
  "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
export function allowedRequest(url: string, origin: string, method: string) {
  if (!ownsLab(origin)) return false
  const parsed = new URL(url)
  if (parsed.origin !== origin || parsed.username || parsed.password) return false
  if (method === 'POST') return parsed.pathname === '/api/orders' && !parsed.search
  if (method !== 'GET') return false
  if (parsed.pathname === '/') return ['', '?fixed=0', '?fixed=1'].includes(parsed.search)
  if (parsed.pathname === '/api/stock') return /^\?seed=\d{1,5}&i=\d{1,2}$/.test(parsed.search)
  return assets.has(parsed.pathname) && !parsed.search
}

function stockDelay(seed: number, i: number) {
  // Deliberate waves of slow fixture responses and a reproducible variation in service time.
  const peak = (center: number, width: number) => Math.exp(-(((i - center) / width) ** 2))
  const variation = Math.abs(Math.sin((seed + 1) * 213.1 + i * 999.8) * 473.3) % 1
  return Math.round(
    12 +
      17 * variation +
      8 * Math.sin(i * 1.59) +
      21 * peak(8, 2.4) +
      70 * peak(19, 1.7) +
      44 * peak(29, 4) +
      22 * peak(40, 2) +
      47 * peak(44, 1),
  )
}

async function serve(req: IncomingMessage, res: ServerResponse, origin: string) {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Content-Security-Policy', policy)
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  res.setHeader('Cache-Control', 'no-store')
  if (
    req.headers.host !== origin.slice(7) ||
    !req.url?.startsWith('/') ||
    (req.headers.origin && req.headers.origin !== origin)
  ) {
    res.writeHead(403).end()
    return
  }
  const url = new URL(origin + req.url)
  if (!allowedRequest(url.href, origin, req.method ?? '')) {
    res.writeHead(404).end()
    return
  }
  const asset = assets.get(url.pathname)
  if (asset) {
    res.writeHead(200, { 'Content-Type': asset.type }).end(asset.bytes)
    return
  }
  res.setHeader('Content-Type', 'application/json')
  if (url.pathname === '/api/stock') {
    await sleep(
      stockDelay(Number(url.searchParams.get('seed')), Number(url.searchParams.get('i')) % 48),
    )
    res.end('{"available":true}')
    return
  }
  if (req.headers['content-type'] !== 'application/json' || req.headers.origin !== origin) {
    res.writeHead(403).end()
    return
  }
  let body = ''
  let size = 0
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length
    if (size > 256) {
      res.writeHead(413, { Connection: 'close' }).end()
      return
    }
    body += chunk.toString()
  }
  let order
  try {
    order = JSON.parse(body)
  } catch {
    res.writeHead(400).end()
    return
  }
  if (
    order?.sku !== 'orbit-01' ||
    Object.keys(order).length !== 2 ||
    !Number.isInteger(order.quantity) ||
    order.quantity < 1 ||
    order.quantity > 9
  ) {
    res.writeHead(422).end('{"error":"SKU and quantity required"}')
    return
  }
  // The fixture owns the price. It never accepts discounts or payment claims.
  const unitCents = 24900
  res
    .writeHead(201)
    .end(
      JSON.stringify({
        receipt: 'ORBIT-001',
        currency: 'USD',
        totalCents: unitCents * order.quantity,
      }),
    )
}

export async function startLab() {
  let url = ''
  const http = createServer({ requestTimeout: 5000, headersTimeout: 5000 }, (req, res) => {
    void serve(req, res, url).catch(() => {
      res.writeHead(400).end()
    })
  })
  http.maxConnections = 32
  http.listen(0, '127.0.0.1')
  await once(http, 'listening')
  const address = http.address()
  if (!address || typeof address === 'string') throw new Error('Unable to bind the Orbit demo')
  url = 'http://127.0.0.1:' + address.port
  labs.add(url)
  return {
    url,
    close: async () => {
      labs.delete(url)
      const closed = once(http, 'close')
      http.close()
      http.closeAllConnections()
      await closed
    },
  }
}
