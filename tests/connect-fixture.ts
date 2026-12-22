import type { TestContext } from 'node:test'
import { EventEmitter } from 'node:events'
import https, { type RequestOptions } from 'node:https'
import { Resolver } from 'node:dns/promises'
import { Readable } from 'node:stream'
import type { IncomingMessage } from 'node:http'

// Only the transport is substituted. Chromium parses and measures a real offline document.
export const shop = `<!doctype html><html><head><title>Folio · Test storefront</title>
<meta http-equiv="refresh" content="0; URL=https://denied.invalid/">
<link rel="stylesheet" href="/theme.css?v=1"><link rel="stylesheet" href="https://assets.invalid/other.css">
</head><body><main class="shopify-section"><h1>Field journal</h1>
<img src="/private.jpg"><script>document.documentElement.lang="de";fetch('/ignored')</script>
<a href="/collections/travel">Travel</a><a href="/products/archived">Archive</a>
<a href="/contact">Contact</a><a href="/about">About</a><a href="/docs">Docs</a>
<a href="/cart/add">Add item</a><a href="https://elsewhere.invalid/">Outbound</a>
<a href="/pages/offer?private=yes">Tracking</a><p>private-canary</p></main></body></html>`
export function publicFixture(t: TestContext) {
  const calls: RequestOptions[] = []
  const fixture = {
    calls,
    addresses: ['93.184.216.34'],
    txt: [['not-verified']],
    html: shop,
    txtQuery: '',
  }
  t.mock.method(Resolver.prototype, 'resolve4', async () => fixture.addresses)
  t.mock.method(Resolver.prototype, 'resolveTxt', async (host: string) => {
    fixture.txtQuery = host
    return fixture.txt
  })
  t.mock.method(https, 'request', (options: RequestOptions, cb: (res: IncomingMessage) => void) => {
    const req = new EventEmitter()
    return Object.assign(req, {
      end() {
        calls.push(options)
        const path = options.path
        if (path === '/slow') {
          options.signal!.addEventListener('abort', () => req.emit('error', new Error('Aborted')), {
            once: true,
          })
          return
        }
        const location =
          path === '/gated'
            ? '/password'
            : path === '/leave'
              ? 'https://another.example.org/'
              : path === '/loop'
                ? '/loop'
                : path === '/canonical'
                  ? 'https://www.store.example.org/'
                  : undefined
        const status = location
          ? 302
          : path === '/products/archived'
            ? 404
            : path === '/limited'
              ? 429
              : path === '/locked'
                ? 403
                : path === '/contact'
                  ? 405
                  : 200
        const style = path === '/theme.css?v=1',
          json = path === '/wp-json/' || path === '/repos/example/demo'
        const body =
          path === '/repos/example/demo'
            ? '{"full_name":"example/demo","private":false,"archived":false}'
            : style
              ? 'body{margin:0} main{min-width:550px}'
              : json
                ? '{"namespaces":["wp/v2"],"title":"private-canary"}'
                : path === '/large'
                  ? 'x'.repeat(2097153)
                  : fixture.html
        cb(
          Object.assign(Readable.from([Buffer.from(body)]), {
            statusCode: status,
            complete: true,
            headers: {
              location,
              'content-type': style ? 'text/css' : json ? 'application/json' : 'text/html',
            },
          }) as unknown as IncomingMessage,
        )
      },
    })
  })
  return fixture
}
