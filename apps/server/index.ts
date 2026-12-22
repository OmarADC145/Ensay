import { desktopOrigin, type WindowPipe } from './window.ts'
import { updates } from './updates.ts'
import { intelligence } from './intelligence.ts'
import { createConnect } from './connect.ts'
import { createProviders } from './providers.ts'
import { rehearse } from '../../packages/runner/recovery.ts'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { availableParallelism } from 'node:os'
import { z } from 'zod'
import { startLab } from '../demo/index.ts'
import {
  catalog,
  runInput,
  scenarioSchema,
  type Project,
  type State,
} from '../../packages/protocol/index.ts'
import { authorization } from './authorization.ts'
import { models, modelBusy } from './models.ts'
import { flowSchema } from '../../packages/protocol/index.ts'
import { makeProof, inspectProof } from '../../packages/evidence/index.ts'
import { openStore } from './storage.ts'
import { scheduler } from './execution.ts'
import { RequestError, respond, parse, protect, serveUI, previewHost } from './http.ts'

const createProject = z.strictObject({ name: z.string().trim().min(1).max(48) })
const updateProject = z
  .strictObject({
    fixed: z.boolean().optional(),
    flow: flowSchema.optional(),
    scenarios: z.array(scenarioSchema).max(32).optional(),
  })
  .refine(
    (input) =>
      input.fixed !== undefined || input.scenarios !== undefined || input.flow !== undefined,
  )
const settings = z.strictObject({ retention: z.int().min(5).max(100) })

export async function start(
  port = 3000,
  dir = process.env.ENSAY_DATA || '.ensay',
  restart?: () => void,
  pipe?: WindowPipe,
) {
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Invalid port.')
  const preview = previewHost(port)
  if (preview)
    throw Error('Shared previews are disabled. Start ENSAY locally without ENSAY_PREVIEW_HOST.')
  const store = openStore(dir)
  let lab = pipe
    ? undefined
    : await startLab().catch((err) => {
        store.close()
        throw err
      })
  let launching: ReturnType<typeof startLab> | undefined
  const labUrl = () => lab?.url ?? 'https://demo.invalid'
  async function readyLab() {
    if (lab) return
    launching ??= startLab()
    try {
      lab = await launching
    } finally {
      launching = undefined
    }
  }
  const clients = new Set<ServerResponse>()
  const notify = (runId?: string) => {
    pipe?.notify(runId)
    for (const stream of clients) {
      if (!stream.write('data: ' + (runId ? 'run:' + runId : 'update') + '\n\n')) stream.destroy()
    }
  }
  const runner = scheduler(store, labUrl, notify)
  let recovery:
    { id: string; cancel: AbortController; task: ReturnType<typeof rehearse> } | undefined
  let inspecting = false
  const providers = createProviders()
  const externalBusy = (): boolean => providers.busy || connect.busy || ai.busy
  const auth = authorization(
    store,
    labUrl,
    (): boolean => runner.busy || modelBusy() || !!recovery || externalBusy(),
  )
  const occupied = (): boolean =>
    runner.busy || modelBusy() || !!recovery || auth.busy || inspecting
  const connect = createConnect((): boolean => occupied() || providers.busy || ai.busy)
  const ai = intelligence(
    dir,
    () => store.runs,
    () => connect.last(),
    (): boolean => occupied() || providers.busy || connect.busy,
  )
  const update =
    restart && process.env.ENSAY_DESKTOP
      ? updates(dir, process.env.ENSAY_DESKTOP, () => occupied() || externalBusy(), restart)
      : undefined
  let closing = false
  async function handle(req: IncomingMessage, res: ServerResponse) {
    const path = protect(req, res, port, preview, pipe?.nonce)
    const method = req.method
    if (closing || update?.applying) throw new RequestError(503, 'Server shutting down.')
    if (!path.startsWith('/api/') && method === 'GET') return serveUI(res, path)
    if (update && path.startsWith('/api/update/')) return update.handle(path, req, res)
    if (path.startsWith('/api/ai/')) return ai.handle(path, req, res)
    if (path.startsWith('/api/connect/')) return connect.handle(path, req, res)
    if (path.startsWith('/api/providers/')) {
      if (occupied() || connect.busy || ai.busy)
        throw new RequestError(409, 'Wait for the active task to finish.')
      return providers.handle(path, req, res)
    }
    if (method === 'GET' && path === '/api/events') {
      if (clients.size >= 16) throw new RequestError(429, 'Too many open streams.')
      clients.add(res)
      res.on('close', () => clients.delete(res))
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'X-Accel-Buffering': 'no' })
      res.write('data: update\n\n')
      return
    }
    if (method === 'GET' && path === '/api/state') {
      return respond(res, {
        projects: store.projects,
        runs: store.runs,
        retention: store.retention,
        desktop: update ? true : undefined,
        lab: pipe ? '' : labUrl(),
        resources: {
          cores: availableParallelism(),
          storedBytes: store.storedBytes(),
          rssMB: Math.round(process.memoryUsage.rss() / 1048576),
          lowResource: process.env.ENSAY_LOW_RESOURCE === '1',
          freeMB: Math.round(process.availableMemory() / 1048576),
        },
      } satisfies State)
    }
    if (method === 'POST' && path === '/api/recovery/cancel') {
      const { id } = await parse(req, z.strictObject({ id: z.uuidv4() }))
      if (!recovery || recovery.id !== id)
        throw new RequestError(409, 'No matching recovery experiment.')
      recovery.cancel.abort()
      await recovery.task.catch(() => {})
      return respond(res, { stopped: true })
    }
    if (method === 'POST' && path === '/api/recovery') {
      const { id, ...options } = await parse(
        req,
        z.strictObject({
          id: z.uuidv4(),
          requests: z.int().min(6).max(96),
          concurrency: z.int().min(1).max(4),
        }),
      )
      if (closing || occupied() || externalBusy())
        throw new RequestError(409, 'Wait for the active task to finish.')
      const cancel = new AbortController()
      const task = rehearse(options, cancel.signal)
      recovery = { id, cancel, task }
      res.once('close', () => {
        if (!res.writableEnded) cancel.abort()
      })
      try {
        return respond(res, await task)
      } catch {
        throw new RequestError(
          409,
          cancel.signal.aborted
            ? 'Stopped by operator.'
            : 'Lab stopped. Check resource limits and retry.',
        )
      } finally {
        recovery = undefined
      }
    }
    if (method === 'POST' && path === '/api/inspect-proof') {
      if (runner.busy || recovery || inspecting || externalBusy())
        throw new RequestError(409, 'Wait for the active operation to finish.')
      inspecting = true
      try {
        return respond(res, await inspectProof(req))
      } catch {
        throw new RequestError(
          400,
          'Invalid or unsupported proof. Check the format, size and digests.',
        )
      } finally {
        inspecting = false
      }
    }
    if (path.startsWith('/api/models')) {
      if (preview || runner.busy || recovery || auth.busy || externalBusy())
        throw new RequestError(409, 'Model discovery requires an idle local server.')
      return models(path, req, res)
    }
    const connection = path.match(/^\/api\/projects\/([a-f0-9-]{36})\/(challenge|connect|health)$/)
    if (method === 'POST' && connection) {
      if (preview) throw new RequestError(403, 'Connect from loopback with preview disabled.')
      const result = await auth.handle(connection[1], connection[2], req, port)
      if (connection[2] === 'connect') notify()
      return respond(res, result)
    }
    const shotMatch = path.match(/^\/api\/shots\/([a-f0-9]{64})$/)
    if (method === 'GET' && shotMatch) {
      const png = store.getShot(shotMatch[1])
      if (!png) throw new RequestError(404, 'Screenshot not found.')
      res.writeHead(200, { 'Content-Type': 'image/png' })
      res.end(png)
      return
    }
    const proofMatch = path.match(/^\/api\/runs\/([a-f0-9-]{36})\/proof$/)
    if (method === 'GET' && proofMatch) {
      const run = store.runs.find((r) => r.id === proofMatch[1])
      if (!run) throw new RequestError(404, 'Run not found.')
      if (run.status === 'running') throw new RequestError(409, 'Wait for this run to finish.')
      const body = makeProof(run, (id) => {
        const bytes = store.getShot(id)
        if (!bytes) throw new RequestError(409, 'Missing screenshot. Cannot build proof.')
        return bytes
      })
      res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': 'attachment; filename="ensay-' + run.id + '.proof"',
      })
      res.end(body)
      return
    }
    if (method === 'POST' && path === '/api/projects') {
      const { name } = await parse(req, createProject)
      if (store.projects.length >= 16) throw new RequestError(409, 'Limit of 16 projects reached.')
      if (store.projects.some((p) => p.name.toLowerCase() === name.toLowerCase()))
        throw new RequestError(409, 'Project name already exists.')
      const project: Project = {
        id: randomUUID(),
        created: Date.now(),
        fixed: false,
        name,
        scenarios: [],
      }
      store.putProject(project)
      store.projects.unshift(project)
      notify()
      return respond(res, project, 201)
    }
    const projectMatch = path.match(/^\/api\/projects\/([a-f0-9-]{36})$/)
    if (method === 'PATCH' && projectMatch) {
      const update = await parse(req, updateProject)
      if (update.scenarios) {
        const names = [...catalog, ...update.scenarios].map((s) => s.name.toLowerCase())
        if (new Set(names).size !== names.length)
          throw new RequestError(409, 'Scenario names must be unique, including presets.')
      }
      const index = store.projects.findIndex((p) => p.id === projectMatch[1])
      if (index < 0) throw new RequestError(404, 'Project not found.')
      if (store.projects[index].target) {
        if (preview || update.scenarios || update.fixed !== undefined)
          throw new RequestError(400, 'Only a local flow is allowed.')
      } else if (update.flow) throw new RequestError(400, 'Connect a local application first.')
      const project = { ...store.projects[index], ...update }
      store.putProject(project)
      store.projects[index] = project
      notify()
      return respond(res, project)
    }
    if (method === 'DELETE' && projectMatch) {
      const id = projectMatch[1]
      if (!store.projects.some((p) => p.id === id))
        throw new RequestError(404, 'Project not found.')
      if (runner.busy)
        throw new RequestError(409, 'Cancel the active run before deleting a project.')
      if (store.projects.length === 1) throw new RequestError(409, 'Keep at least one project.')
      store.removeProject(id)
      store.runs = store.runs.filter((r) => r.projectId !== id)
      store.projects = store.projects.filter((p) => p.id !== id)
      notify()
      return respond(res, {})
    }
    if (method === 'POST' && path === '/api/runs') {
      const input = await parse(req, runInput)
      if (
        pipe &&
        !lab &&
        !store.projects.find((p) => p.id === input.projectId)?.target &&
        (input.engine === 'journey' || input.engine === 'load')
      )
        await readyLab()
      if (closing || update?.applying) throw new RequestError(503, 'Closing window.')
      if (modelBusy() || recovery || auth.busy || inspecting || externalBusy())
        throw new RequestError(409, 'Another operation is in progress.')
      if (preview && store.projects.find((p) => p.id === input.projectId)?.target)
        throw new RequestError(403, 'Local apps require loopback mode.')
      return respond(res, runner.start(input), 202)
    }
    if (method === 'POST' && path === '/api/cancel') {
      await parse(req, z.strictObject({}))
      runner.cancel()
      return respond(res, {}, 202)
    }
    const runMatch = path.match(/^\/api\/runs\/([a-f0-9-]{36})$/)
    if ((method === 'GET' || method === 'DELETE') && runMatch) {
      const run = store.runs.find((r) => r.id === runMatch[1])
      if (!run) throw new RequestError(404, 'Run not found.')
      if (method === 'GET') return respond(res, run)
      if (run.status === 'running')
        throw new RequestError(409, 'Cancel this run before deleting it.')
      store.removeRun(run.id)
      store.runs = store.runs.filter((r) => r !== run)
      notify()
      return respond(res, {})
    }
    if (method === 'PATCH' && path === '/api/settings') {
      const { retention } = await parse(req, settings)
      if (runner.busy) throw new RequestError(409, 'Wait for this run to finish.')
      store.runs = store.setRetention(retention)
      store.retention = retention
      notify()
      return respond(res, {})
    }
    throw new RequestError(404, 'Route not found.')
  }

  const server = createServer(
    { headersTimeout: 5000, requestTimeout: pipe ? 310000 : 10000, maxHeaderSize: 8192 },
    (req, res) => {
      void handle(req, res).catch((err) => {
        if (!req.complete && !res.headersSent) res.setHeader('Connection', 'close')
        if (err instanceof RequestError) return respond(res, { error: err.message }, err.status)
        console.error(
          JSON.stringify({ level: 'error', event: 'request-failed', code: err?.code ?? 'unknown' }),
        )
        if (!res.headersSent)
          respond(res, { error: 'Request failed. Check the server log and local storage.' }, 500)
        else res.destroy()
      })
    },
  )
  server.maxConnections = 64
  try {
    if (pipe) server.listen(pipe.path)
    else server.listen(port, '127.0.0.1')
    await once(server, 'listening')
    const address = server.address()
    if (!pipe) {
      if (!address || typeof address === 'string') throw new Error('Missing listener address.')
      port = address.port
    }
  } catch (err) {
    store.close()
    await launching?.catch(() => {})
    await lab?.close()
    throw err
  }
  const ping = setInterval(() => {
    for (const client of clients) if (!client.write(': ping\n\n')) client.destroy()
  }, 15_000)
  async function close() {
    if (closing) return
    closing = true
    auth.close()
    update?.close()
    ai.close()
    providers.close()
    await connect.close()
    clearInterval(ping)
    const stopped = new Promise<void>((resolve) => server.close(() => resolve()))
    server.closeAllConnections()
    recovery?.cancel.abort()
    await recovery?.task.catch(() => {})
    await runner.close()
    await stopped
    store.close()
    await launching?.catch(() => {})
    await lab?.close()
  }
  return { url: pipe ? desktopOrigin : 'http://127.0.0.1:' + port, close }
}

if (import.meta.main) {
  const app = await start(Number(process.env.ENSAY_PORT ?? process.env.PORT ?? 3000))
  console.log('ENSAY  ' + app.url)
  process.once('SIGINT', () => void app.close())
  process.once('SIGTERM', () => void app.close())
}
