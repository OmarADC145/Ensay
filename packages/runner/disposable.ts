import { browserOrigin } from './boundary.ts'
import { sampleValues } from '../protocol/local.ts'

// One closure per browser context. No disk, sockets, arbitrary values or real credentials.
export function syntheticService() {
  let signedIn = false
  let item: string | undefined
  let count = 0
  return (url: string, method: string, raw: string | null) => {
    if (++count > 24 || !url.startsWith(browserOrigin + '/__ensay/') || (raw?.length ?? 0) > 128)
      throw Error('Invalid simulation request')
    const path = url.slice(browserOrigin.length)
    const reply = (status: number, data: object) => ({
      status,
      body: Buffer.from(JSON.stringify(data)),
      mime: 'application/json',
      policy: undefined,
    })
    const body = raw ? JSON.parse(raw) : null
    if (path === '/__ensay/session' && method === 'POST' && body?.alias === sampleValues.Name) {
      signedIn = true
      return reply(200, { signedIn })
    }
    if (!signedIn) return reply(401, { signedIn })
    if (path === '/__ensay/session' && method === 'DELETE') {
      signedIn = false
      return reply(200, { signedIn })
    }
    if (path !== '/__ensay/notes') throw Error('Unknown simulation route')
    if (method === 'GET') return reply(200, { title: item ?? null })
    if (method === 'DELETE' && item !== undefined) {
      item = undefined
      return reply(200, { deleted: true })
    }
    if ((method === 'POST' && item === undefined) || (method === 'PATCH' && item !== undefined)) {
      if (body?.title !== sampleValues.Task && body?.title !== sampleValues.Search)
        throw Error('Use synthetic input')
      item = body.title
      return reply(method === 'POST' ? 201 : 200, { title: item })
    }
    throw Error('Unknown simulation operation')
  }
}
