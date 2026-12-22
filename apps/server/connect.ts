import type { Swarm } from '../../packages/protocol/swarm.ts'
import { staticSite, archiveLimit } from '../../packages/runner/archive.ts'
import { randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { z } from 'zod'
import type { DomainRecord, PageReport } from '../../packages/protocol/connect.ts'
import { InspectionError, website, verifyText } from '../../packages/runner/public-https.ts'
import { inspectWebsite } from '../../packages/runner/inspect.ts'
import { parse, respond, RequestError } from './http.ts'

async function readZip(req: IncomingMessage, signal: AbortSignal) {
  if (req.headers['content-type'] !== 'application/zip' || req.headers['content-encoding'])
    throw new RequestError(415, 'Expected a ZIP file.')
  const size = Number(req.headers['content-length'])
  if (!Number.isInteger(size) || size <= 0 || size > archiveLimit)
    throw new RequestError(413, 'Select a ZIP up to 5 MiB.')
  const chunks: Buffer[] = []
  const abort = () => req.destroy()
  signal.addEventListener('abort', abort, { once: true })
  try {
    for await (const chunk of req) {
      signal.throwIfAborted()
      chunks.push(chunk)
    }
    signal.throwIfAborted()
    return staticSite(Buffer.concat(chunks))
  } finally {
    signal.removeEventListener('abort', abort)
  }
}
const pace = z.enum(['auto', 'eco', 'off'])
const inspect = z.strictObject({
  id: z.uuidv4(),
  url: z.string().trim().min(1).max(1024),
  mode: z.enum(['page', 'links', 'json']),
  pace: pace.optional(),
})
const domain = z.strictObject({ url: z.string().trim().min(1).max(1024) })
const stop = z.strictObject({ id: z.uuidv4() })
export function createConnect(occupied: () => boolean) {
  let job: { id: string; controller: AbortController; finished: Promise<unknown> } | undefined
  let last: PageReport | undefined
  let live: Swarm | undefined
  let progress = ''
  let started = 0
  let record: DomainRecord | undefined
  let closed = false
  const attempts: { time: number; id?: string }[] = []
  return {
    last: () => last,
    get busy() {
      return !!job
    },
    async close() {
      closed = true
      record = undefined
      job?.controller.abort()
      await job?.finished.catch(() => {})
    },
    async handle(path: string, req: IncomingMessage, res: ServerResponse) {
      if (req.method !== 'POST') throw new RequestError(405, 'POST required.')
      if (path === '/api/connect/progress') {
        const { id } = await parse(req, stop)
        if (!job || job.id !== id) throw new RequestError(409, 'No matching inspection.')
        return respond(res, {
          stage: progress,
          swarm: live,
          elapsedMs: Math.round(performance.now() - started),
        })
      }
      if (path === '/api/connect/stop') {
        const { id } = await parse(req, stop)
        if (!job || job.id !== id) throw new RequestError(409, 'No matching inspection.')
        job.controller.abort()
        await job.finished.catch(() => {})
        return respond(res, { stopped: true })
      }
      if (path === '/api/connect/forget') {
        await parse(req, z.strictObject({}))
        record = undefined
        return respond(res, { forgotten: true })
      }
      const kind = path.slice('/api/connect/'.length)
      if (!['inspect', 'archive', 'challenge', 'verify'].includes(kind))
        throw new RequestError(404, 'Unknown connection operation.')
      const archive = kind === 'archive'
      const cadence = pace.safeParse(req.headers['x-ensay-pace'] ?? 'off')
      if (!cadence.success) throw new RequestError(400, 'Unknown agent setting.')
      const idHeader = req.headers['x-inspection-id']
      if (archive && !z.uuidv4().safeParse(idHeader).success)
        throw new RequestError(400, 'Invalid inspection ID.')
      const details = archive
        ? { kind: 'inspect' as const, mode: 'page' as const, id: String(idHeader), url: '' }
        : kind === 'inspect'
          ? { kind: 'inspect' as const, ...(await parse(req, inspect)) }
          : { kind: 'domain' as const, ...(await parse(req, domain)) }
      if (closed || job || occupied())
        throw new RequestError(409, 'Wait for the current task to finish.')
      const controller = new AbortController()
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(30000)])
      const cancel = () => {
        if (!res.writableEnded) controller.abort()
      }
      res.once('close', cancel)
      try {
        const host = archive ? '' : website(details.url).hostname
        if (kind === 'challenge') {
          if (host.length > 246)
            throw new RequestError(400, 'Domain too long for a TXT verification name.')
          record = {
            host,
            name: '_ensay.' + host,
            value: 'ensay-verification=' + randomBytes(24).toString('hex'),
            expires: Date.now() + 30 * 60 * 1000,
          }
          return respond(res, record)
        }
        while (attempts.length && attempts[0].time <= Date.now() - 60000) attempts.shift()
        if (attempts.length >= 6)
          throw new RequestError(
            429,
            'Six connection checks per minute. Please wait before trying again.',
          )
        // A transport retry after disconnect must never restart the cancelled outbound work.
        const id = details.kind === 'inspect' ? details.id : undefined
        if (id && attempts.some((attempt) => attempt.id === id))
          throw new RequestError(
            409,
            'This inspection was already started. Start a new inspection.',
          )
        attempts.push({ time: Date.now(), id })
        const active = record
        if (
          details.kind !== 'inspect' &&
          (!active || active.host !== host || Date.now() >= active.expires)
        )
          throw new RequestError(400, 'Request a fresh TXT record for this exact domain.')
        started = performance.now()
        live = undefined
        const reportTeam = (team: Swarm) => {
          live = team
        }
        progress = archive ? 'Validating the local ZIP' : 'Starting inspection'
        const stage = (value: string) => {
          progress = value
        }
        const finished = archive
          ? readZip(req, signal).then((data) =>
              inspectWebsite('', 'page', signal, stage, data, cadence.data, reportTeam),
            )
          : details.kind === 'inspect'
            ? inspectWebsite(
                details.url,
                details.mode,
                signal,
                stage,
                undefined,
                details.pace,
                reportTeam,
              )
            : verifyText(host, active!.value, signal)
        job = { id: details.kind === 'inspect' ? details.id : 'dns', controller, finished }
        const result = await finished
        signal.throwIfAborted()
        if (kind === 'verify') {
          const verified = !!result && !!active && active === record && Date.now() < active.expires
          if (verified) record = undefined
          return respond(res, { verified, host })
        }
        if (typeof result === 'boolean' || details.kind !== 'inspect') throw Error()
        result.inspectionId = details.id
        last = { ...result, domain: '', links: result.links?.map((l) => ({ ...l, path: '' })) }
        return respond(res, result)
      } catch (err) {
        if (err instanceof RequestError) throw err
        if (signal.aborted)
          throw new RequestError(
            408,
            controller.signal.aborted
              ? 'Inspection stopped.'
              : 'Inspection timed out after 30 seconds.',
          )
        if (err instanceof InspectionError) throw new RequestError(400, err.message)
        throw new RequestError(
          422,
          archive
            ? 'Could not open this static ZIP. Check its HTML, styles and Chromium installation.'
            : 'Could not inspect this address. Check HTTPS, site availability and the local Chromium installation.',
        )
      } finally {
        res.off('close', cancel)
        job = undefined
      }
    },
  }
}
