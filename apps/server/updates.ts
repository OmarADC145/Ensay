import type { IncomingMessage, ServerResponse } from 'node:http'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { join } from 'node:path'
import { open, rename, rm } from 'node:fs/promises'
import { z } from 'zod'
import { parse, respond, RequestError } from './http.ts'

const limit = 700 * 1024 * 1024
const fixed = 'https://github.com/OmarADC145/Ensay/releases/latest/download/ENSAY-Setup.exe'
const allowed = new Set([
  'github.com',
  'release-assets.githubusercontent.com',
  'objects.githubusercontent.com',
])
const empty = z.strictObject({})
const confirmation = z.strictObject({ digest: z.string().regex(/^[0-9a-f]{64}$/) })
const release = confirmation.extend({
  notes: z.string().max(2000),
  sequence: z.int().positive(),
  version: z.string().min(1).max(80),
  prefix: z.int().positive(),
})
type Release = z.infer<typeof release>

async function download(signal: AbortSignal) {
  let dest = new URL(fixed)
  for (let i = 0; i < 5; i++) {
    if (dest.protocol !== 'https:' || !allowed.has(dest.host) || dest.username || dest.password)
      break
    const response = await fetch(dest, { redirect: 'manual', credentials: 'omit', signal })
    if (response.status === 200 && response.body)
      return { data: response.body, length: Number(response.headers.get('content-length') || 0) }
    await response.body?.cancel()
    if (response.status === 404)
      throw new RequestError(
        404,
        'No public installer is available. During private review, choose a signed file from the owner.',
      )
    const location = response.headers.get('location')
    if (!location || ![301, 302, 303, 307, 308].includes(response.status)) break
    dest = new URL(location, dest)
  }
  throw new RequestError(502, 'Download unavailable. Retry later or choose a signed file.')
}

export function updates(dir: string, supervisor: string, busy: () => boolean, restart: () => void) {
  const incoming = join(dir, '..', 'incoming.exe')
  let staged: Release | undefined
  let task: AbortController | undefined
  let received = 0,
    expected = 0,
    applying = false
  const verify = async (signal: AbortSignal) => {
    const { stdout } = await promisify(execFile)(supervisor, ['--verify'], {
      signal,
      windowsHide: true,
      maxBuffer: 16384,
      timeout: 60000,
    })
    return release.parse(JSON.parse(stdout))
  }
  return {
    get applying() {
      return applying
    },
    close() {
      task?.abort()
    },
    async handle(path: string, req: IncomingMessage, res: ServerResponse) {
      const op = path.slice('/api/update/'.length)
      if (req.method !== 'POST' || !['status', 'apply', 'download', 'stage', 'cancel'].includes(op))
        throw new RequestError(400, 'Invalid update operation.')
      const fields = op === 'apply' ? await parse(req, confirmation) : undefined
      if (!fields && op !== 'stage') await parse(req, empty)
      if (op === 'status')
        return respond(res, {
          version: process.env.ENSAY_VERSION,
          staged,
          busy: busy(),
          receiving: !!task,
          received,
          expected,
        })
      if (op === 'cancel') {
        task?.abort()
        return respond(res, {})
      }
      if (task || applying || busy())
        throw new RequestError(409, 'Finish or cancel the active task before updating.')
      const controller = (task = new AbortController())
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(300000)])
      const temp = incoming + '.part'
      const cancel = () => controller.abort()
      res.once('close', cancel)
      try {
        if (fields) {
          if (!staged || staged.digest !== fields.digest)
            throw new RequestError(409, 'Review the signed installer again.')
          const current = await verify(signal)
          if (current.digest !== fields.digest)
            throw new RequestError(409, 'Package changed. Choose the file again.')
          if (busy()) throw new RequestError(409, 'Wait for the current inspection to finish.')
          signal.throwIfAborted()
          applying = true
          res.once('finish', restart)
          return respond(res, { restarting: true })
        }
        staged = undefined
        received = expected = 0
        if (
          op === 'stage' &&
          (req.headers['content-type'] !== 'application/octet-stream' ||
            req.headers['content-encoding'])
        )
          throw new RequestError(415, 'Choose the original ENSAY-Setup.exe.')
        const { data, length } =
          op === 'download'
            ? await download(signal)
            : { data: req, length: Number(req.headers['content-length']) }
        if (!Number.isSafeInteger(length) || length < 0 || length > limit)
          throw new RequestError(413, 'Installer must be under 700 MiB.')
        expected = length
        await rm(temp, { force: true })
        const file = await open(temp, 'wx', 0o600)
        const interrupt = () => req.destroy()
        if (op === 'stage') signal.addEventListener('abort', interrupt, { once: true })
        try {
          for await (const chunk of data) {
            signal.throwIfAborted()
            received += chunk.length
            if (received > limit) throw new RequestError(413, 'Installer too large.')
            await file.writeFile(chunk)
          }
        } finally {
          signal.removeEventListener('abort', interrupt)
          await file.close()
        }
        if (!received || (expected && received !== expected)) throw Error()
        signal.throwIfAborted()
        await rename(temp, incoming)
        staged = await verify(signal)
        return respond(res, staged)
      } catch (e) {
        if (!staged) await rm(incoming, { force: true }).catch(() => {})
        if (e instanceof RequestError) throw e
        throw new RequestError(
          422,
          signal.aborted
            ? 'Update cancelled. You can retry.'
            : 'Incomplete, untrusted or older package. Check storage and retry with a newer signed installer.',
        )
      } finally {
        res.off('close', cancel)
        controller.abort()
        await rm(temp, { force: true }).catch(() => {})
        task = undefined
      }
    },
  }
}
