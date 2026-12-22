import { type IncomingMessage, type ServerResponse } from 'node:http'
import { z } from 'zod'
import { ollama, modelTag } from '../../packages/model-adapters/ollama.ts'
import { parse, respond, RequestError } from './http.ts'

// The dashboard never forwards user content or accepts a service address.
// Size is an additional guard, not a guarantee of the remote process's RAM use.
const maxBytes = 768 * 1024 * 1024
const question = 'How do I reproduce this test?'
const expected = 'replay'
let busy = false
export function modelBusy() {
  return busy
}

export async function models(path: string, req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'POST' || !['/api/models', '/api/models/probe'].includes(path))
    throw new RequestError(404, 'Route not found.')
  if (req.socket.localPort === 11434)
    throw new RequestError(409, 'The dashboard is using the Ollama port.')
  if (busy) throw new RequestError(409, 'Another model request is in progress.')
  busy = true
  const disconnect = new AbortController()
  const abort = () => disconnect.abort()
  res.once('close', abort)
  try {
    const test = path === '/api/models/probe'
    const tag = test ? (await parse(req, z.strictObject({ tag: modelTag }))).tag : undefined
    if (!test) await parse(req, z.strictObject({}))
    if (res.destroyed) return
    if (test && process.availableMemory() < 1024 * 1024 * 1024)
      throw new RequestError(409, 'A probe requires at least 1 GiB available to ENSAY.')
    const signal = AbortSignal.any([disconnect.signal, AbortSignal.timeout(10_000)])
    const provider = ollama(tag, 11434, maxBytes)
    if (!test) {
      const tags = await provider.list(signal)
      return respond(res, { tags, maxBytes, question, expected })
    }
    const result = await provider.classify(question, signal)
    return respond(res, { ...result, matched: result.intent === expected })
  } catch (err) {
    if (res.destroyed) return
    if (err instanceof RequestError) throw err
    throw new RequestError(
      503,
      'No compatible response. Check Ollama, local-only mode and the selected tag. Rules remain available.',
    )
  } finally {
    res.off('close', abort)
    busy = false
  }
}
