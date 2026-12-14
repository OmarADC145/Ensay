import { request } from 'node:http'
import { z } from 'zod'
import { redact } from '../evidence/index.ts'
import { intents, type IntentAdapter } from './index.ts'

// This transport accepts no hostname, follows no redirects and reads a bounded response.
type Route = '/api/status' | '/api/tags' | '/api/generate' | '/api/state'
export async function readLocal(
  port: number,
  path: Route,
  signal: AbortSignal,
  body?: unknown,
): Promise<unknown> {
  const bytes = await new Promise<Buffer>((resolve, reject) => {
    const req = request(
      {
        host: '127.0.0.1',
        port,
        path,
        agent: false,
        signal,
        method: body ? 'POST' : 'GET',
        headers:
          path === '/api/state' ? { 'X-Ensay': '1' } : { 'Content-Type': 'application/json' },
      },
      (res) => {
        const limit = path === '/api/state' ? 16 * 1024 * 1024 : 256 * 1024
        if (res.statusCode !== 200) {
          res.destroy()
          reject(new Error('Local service unavailable'))
          return
        }
        let n = 0
        const chunks: Buffer[] = []
        res.on('data', (chunk: Buffer) => {
          n += chunk.length
          if (n > limit) {
            res.destroy(new Error('Response too large'))
            return
          }
          chunks.push(chunk)
        })
        res.on('end', () => resolve(Buffer.concat(chunks)))
        res.on('error', reject)
      },
    )
    req.on('error', reject)
    req.end(body ? JSON.stringify(body) : undefined)
  })
  return JSON.parse(bytes.toString('utf8'))
}

const local = z.object({ cloud: z.object({ disabled: z.literal(true) }) })
const modelTag = z
  .string()
  .regex(/^[\w.-]+(?:\/[\w.-]+)?:[\w.-]+$/)
  .max(128)
const installed = z.object({
  models: z.array(
    z.object({
      name: z.string(),
      remote_model: z.string().optional(),
      remote_host: z.string().optional(),
      size: z.int().nonnegative(),
    }),
  ),
})
const route = z.strictObject({ intent: z.enum(intents) })
const generation = z.object({
  done: z.literal(true),
  response: z.string().max(128),
  eval_count: z.int().nonnegative().max(32).optional(),
  remote_model: z.never().optional(),
  remote_host: z.never().optional(),
})

export function ollama(
  modelName?: string,
  port = 11434,
): IntentAdapter & { models(signal: AbortSignal): Promise<string[]> } {
  z.int().min(1).max(65535).parse(port)
  async function models(signal: AbortSignal) {
    const timeout = AbortSignal.any([signal, AbortSignal.timeout(3000)])
    local.parse(await readLocal(port, '/api/status', timeout))
    const { models } = installed.parse(await readLocal(port, '/api/tags', timeout))
    return models
      .filter(
        (m) =>
          m.size > 0 &&
          !m.remote_host &&
          !m.remote_model &&
          modelTag.safeParse(m.name).success &&
          !/cloud/i.test(m.name),
      )
      .map((m) => m.name)
  }

  return {
    version: 1,
    models,
    async classify(question, signal) {
      const started = performance.now()
      const timeout = AbortSignal.any([signal, AbortSignal.timeout(20_000)])
      const selected = z.string().trim().min(1).max(256).parse(question)
      const names = await models(timeout)
      const model = modelTag.parse(modelName)
      if (!names.includes(model)) throw new Error('Local model unavailable')
      const raw = await readLocal(port, '/api/generate', timeout, {
        model,
        stream: false,
        keep_alive: 0,
        think: false,
        options: { temperature: 0, num_predict: 32, num_ctx: 1024 },
        system:
          'Classify only the intent of a software testing question. Choose why for failure evidence, replay for reproduction, fix for recommended changes, compare for differences between runs, timing for latency, summary for overall status, or help for unrelated questions. Return only JSON with the key intent.',
        prompt: JSON.stringify({ question: redact(selected) }),
        format: z.toJSONSchema(route),
      })
      const reply = generation.parse(raw)
      return {
        ...route.parse(JSON.parse(reply.response)),
        elapsedMs: Math.round(performance.now() - started),
        outputTokens: reply.eval_count,
      }
    },
  }
}
