import { createHash } from 'node:crypto'
import { execFile } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'
import { z } from 'zod'
import {
  models,
  providers,
  infer,
  ModelError,
  type Provider,
} from '../../packages/model-adapters/inference.ts'
import {
  observe,
  selectGuide,
  targetSchema,
  texts,
} from '../../packages/model-adapters/guidance.ts'
import { included, prepare, prepared, total } from '../../packages/model-adapters/weights.ts'
import type { Run } from '../../packages/protocol/index.ts'
import type { PageReport } from '../../packages/protocol/connect.ts'
import { parse, respond, RequestError } from './http.ts'

const target = z.strictObject({ target: targetSchema })
const explain = target.extend({ consent: z.string().length(64).optional() })
const save = z.strictObject({
  provider: providers,
  key: z
    .string()
    .regex(/^[!-~]{4,512}$/)
    .optional(),
  forget: z.boolean().optional(),
})
const empty = z.strictObject({})
function credentials() {
  const helper = process.platform === 'win32' ? process.env.ENSAY_VAULT : undefined
  const ephemeral = new Map<string, string>()
  async function use(action: 'get' | 'put' | 'remove', id: Provider, key = '') {
    if (id === 'local') return ''
    if (!helper) {
      if (action === 'remove') ephemeral.delete(id)
      if (action === 'put') ephemeral.set(id, key)
      return ephemeral.get(id) ?? ''
    }
    return new Promise<string>((resolve, reject) => {
      const proc = execFile(
        helper,
        ['--vault', action, id],
        { windowsHide: true, maxBuffer: 1024, timeout: 5000 },
        (error, stdout) => {
          if (error)
            reject(
              new ModelError(
                'Windows Credential Manager is unavailable. Check your Windows profile.',
              ),
            )
          else resolve(stdout)
        },
      )
      proc.stdin?.on('error', () => {}).end(key)
    })
  }
  return { use, secure: !!helper }
}
export function intelligence(
  dir: string,
  getRuns: () => Run[],
  last: () => PageReport | undefined,
  occupied: () => boolean,
) {
  const modelDir = join(dir, 'minilm-v1'),
    file = join(dir, 'ai.json')
  const bundled = included(process.env.ENSAY_MODEL_SOURCE)
    ? process.env.ENSAY_MODEL_SOURCE
    : undefined
  const vault = credentials()
  let provider: Provider = 'local'
  try {
    provider = providers.parse(JSON.parse(readFileSync(file, 'utf8')).provider)
  } catch {
    /* First run always starts in local mode. */
  }
  let active: AbortController | undefined
  let downloaded = 0
  const status = async () => ({
    provider,
    model: models[provider],
    secure: vault.secure,
    hasKey: !!(await vault.use('get', provider)),
    local: await prepared(modelDir),
    bundled: !!bundled,
    downloaded,
    total,
  })
  return {
    get busy() {
      return !!active
    },
    close() {
      active?.abort()
    },
    async handle(path: string, req: IncomingMessage, res: ServerResponse) {
      const op = path.slice('/api/ai/'.length)
      if (req.method !== 'POST') throw new RequestError(405, 'POST required.')
      if (op === 'status') {
        await parse(req, empty)
        return respond(
          res,
          await status().catch(() => {
            throw new RequestError(503, 'Cannot access the local credential store.')
          }),
        )
      }
      if (op === 'cancel') {
        await parse(req, empty)
        active?.abort()
        return respond(res, {})
      }
      if (!['save', 'prepare', 'preview', 'explain', 'test'].includes(op))
        throw new RequestError(404, 'Unknown AI request.')
      if (active || occupied()) throw new RequestError(409, 'Wait for the active task to finish.')
      const job = (active = new AbortController())
      const cancel = () => job.abort()
      res.once('close', cancel)
      const signal = AbortSignal.any([
        job.signal,
        AbortSignal.timeout(op === 'prepare' ? 180000 : 25000),
      ])
      try {
        if (op === 'save') {
          const fields = await parse(req, save)
          if (fields.provider === 'llama' && fields.key?.startsWith('sk-'))
            throw new RequestError(400, 'Use a separate local API key.')
          if (fields.forget) await vault.use('remove', fields.provider)
          else if (fields.key) await vault.use('put', fields.provider, fields.key)
          writeFileSync(file, JSON.stringify({ provider: fields.provider }), { mode: 0o600 })
          provider = fields.provider
          return respond(res, await status())
        }
        if (op === 'prepare') {
          await parse(req, empty)
          downloaded = 0
          await prepare(modelDir, bundled, signal, (n) => (downloaded = n))
          return respond(res, await status())
        }
        const start = performance.now()
        if (op === 'test') {
          await parse(req, empty)
          if (provider === 'local') throw new RequestError(400, 'Select an API to test.')
          await infer(
            provider,
            modelDir,
            ['ENSAY connection test'],
            await vault.use('get', provider),
            signal,
          )
          return respond(res, {
            model: models[provider],
            elapsed: Math.round(performance.now() - start),
          })
        }
        const fields = await parse(req, explain)
        const evidence = observe(fields.target, getRuns(), last())
        if (!evidence)
          throw new RequestError(
            422,
            'Insufficient evidence. Reopen the latest complete inspection or repeat the original check.',
          )
        const input = texts(evidence)
        const consent = createHash('sha256')
          .update(JSON.stringify([fields.target, input, provider, evidence.ref]))
          .digest('hex')
        if (op === 'preview')
          return respond(res, { provider, input, consent, model: models[provider], ...evidence })
        if (fields.consent !== consent)
          throw new RequestError(409, 'The evidence or provider changed. Review it again.')
        if (provider === 'local' && !(await prepared(modelDir)))
          throw new RequestError(409, 'Prepare the local model first.')
        const vectors = await infer(
          provider,
          modelDir,
          input,
          await vault.use('get', provider),
          signal,
        )
        signal.throwIfAborted()
        const guide = selectGuide(evidence, vectors)
        if (!guide)
          throw new RequestError(
            422,
            'The model could not identify a reliable explanation. Use the original evidence and repeat the check.',
          )
        return respond(res, {
          ...guide,
          next: evidence.next ?? guide.next,
          fact: evidence.fact,
          ref: evidence.ref,
          event: evidence.event,
          provider,
          model: models[provider],
          elapsed: Math.round(performance.now() - start),
        })
      } catch (e) {
        if (e instanceof RequestError) throw e
        if (signal.aborted)
          throw new RequestError(
            408,
            job.signal.aborted ? 'Cancelled.' : 'Timed out. Retry or use local guidance.',
          )
        if (e instanceof ModelError) throw new RequestError(422, e.message)
        throw new RequestError(
          502,
          op === 'prepare'
            ? 'Setup failed. Check storage and connectivity, then retry.'
            : provider === 'local'
              ? 'Local inference unavailable. Prepare the model again.'
              : 'Connection failed or invalid response. Check your API settings.',
        )
      } finally {
        res.off('close', cancel)
        active = undefined
      }
    },
  }
}
