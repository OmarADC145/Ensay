import type { IncomingMessage, ServerResponse } from 'node:http'
import https from 'node:https'
import { z } from 'zod'
import { publicAddress } from '../../packages/runner/public-https.ts'
import type { ProviderInfo } from '../../packages/protocol/providers.ts'
import { parse, respond, RequestError } from './http.ts'

const owner = '[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?'
const shop = '[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?'
const repository = new RegExp(
  '^(?:https://github\\.com/)?(' + owner + '/(?!\\.{1,2}/?$)[a-z0-9_.-]{1,100})/?$',
  'i',
)
const storefront = new RegExp('^(?:https://)?(' + shop + '\\.myshopify\\.com)/?$', 'i')
const tokenLike = /(?:github_pat_|gh[opusr]_|shp[a-z]{2}_)/i
const primary = new RegExp('^(?:' + shop + '\\.)+[a-z]{2,63}$', 'i')
const schema = z.discriminatedUnion('provider', [
  z.strictObject({
    provider: z.literal('github'),
    target: z
      .string()
      .max(180)
      .regex(repository)
      .refine((name) => !tokenLike.test(name)),
    token: z
      .string()
      .regex(/^github_pat_[a-zA-Z0-9_]{20,240}$/)
      .optional(),
  }),
  z.strictObject({
    provider: z.literal('shopify'),
    target: z.string().max(100).regex(storefront),
    token: z.string().regex(/^shp(?:at|ca|ua)_[a-zA-Z0-9_-]{16,240}$/),
  }),
])
const github = z.object({ full_name: z.string(), private: z.boolean(), archived: z.boolean() })
const shopify = z.object({
  data: z.object({
    shop: z.object({
      myshopifyDomain: z.string(),
      primaryDomain: z.object({ host: z.string().max(253).regex(primary) }),
    }),
  }),
  errors: z.array(z.unknown()).max(0).optional(),
})
const query = JSON.stringify({
  query: 'query EnsayShop { shop { myshopifyDomain primaryDomain { host } } }',
})
const limit = 64 * 1024

// Fixed read operations. Numeric destination, TLS name and Host stay tied to the
// validated origin. No proxy, automatic redirect, retry, cookies or token cache.
async function read(input: z.infer<typeof schema>, signal: AbortSignal): Promise<ProviderInfo> {
  const git = input.provider === 'github'
  const name = (git ? repository : storefront).exec(input.target)![1].toLowerCase()
  const host = git ? 'api.github.com' : name
  const address = await publicAddress(host, signal)
  signal.throwIfAborted()
  const payload = await new Promise<unknown>((resolve, reject) => {
    const req = https.request(
      {
        hostname: address,
        port: 443,
        servername: host,
        rejectUnauthorized: true,
        agent: false,
        signal,
        method: git ? 'GET' : 'POST',
        path: git ? '/repos/' + name : '/admin/api/2026-07/graphql.json',
        maxHeaderSize: 16384,
        headers: {
          Host: host,
          'User-Agent': 'ENSAY-Connect',
          'Accept-Encoding': 'identity',
          ...(git
            ? {
                Accept: 'application/vnd.github+json',
                'X-GitHub-Api-Version': '2026-03-10',
                ...(input.token ? { Authorization: 'Bearer ' + input.token } : {}),
              }
            : {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'X-Shopify-Access-Token': input.token,
              }),
        },
      },
      (res) => {
        res.on('error', reject)
        if (
          res.statusCode !== 200 ||
          !/^application\/json(?:\s*;|$)/i.test(res.headers['content-type'] ?? '') ||
          !['identity', undefined].includes(res.headers['content-encoding']) ||
          Number(res.headers['content-length']) > limit
        ) {
          res.destroy()
          reject(new Error())
          return
        }
        let size = 0
        const chunks: Buffer[] = []
        res.on('data', (part: Buffer) => {
          size += part.length
          if (size > limit) {
            res.destroy()
            reject(new Error())
            return
          }
          chunks.push(part)
        })
        res.on('end', () => {
          try {
            if (!res.complete) throw new Error()
            resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
          } catch {
            reject(new Error())
          }
        })
      },
    )
    req.on('error', reject)
    req.on('upgrade', (_, socket) => {
      socket.destroy()
      reject(new Error())
    })
    req.end(git ? undefined : query)
  })
  if (git) {
    const info = github.parse(payload)
    if (info.full_name.toLowerCase() !== name || (info.private && !input.token)) throw new Error()
    return { provider: 'github', repository: name, private: info.private, archived: info.archived }
  }
  const info = shopify.parse(payload).data.shop
  if (info.myshopifyDomain.toLowerCase() !== host) throw new Error()
  return { provider: 'shopify', shop: host, domain: info.primaryDomain.host.toLowerCase() }
}

export function createProviders() {
  let job: AbortController | undefined
  let closed = false
  return {
    get busy() {
      return !!job
    },
    close() {
      closed = true
      job?.abort()
    },
    async handle(path: string, req: IncomingMessage, res: ServerResponse) {
      if (path !== '/api/providers/read' || req.method !== 'POST')
        throw new RequestError(404, 'Route not found.')
      if (closed || job)
        throw new RequestError(409, 'The provider reader is busy or shutting down.')
      const controller = new AbortController()
      job = controller
      const stop = () => controller.abort()
      res.once('close', stop)
      try {
        const fields = await parse(req, schema)
        if (res.destroyed) return
        let info: ProviderInfo
        try {
          info = await read(fields, AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]))
        } catch {
          if (res.destroyed) return
          throw new RequestError(
            502,
            'Metadata unavailable. Check the account, address, token permissions and provider availability.',
          )
        }
        if (!res.destroyed && !closed) respond(res, info)
      } finally {
        res.off('close', stop)
        job = undefined
      }
    },
  }
}
