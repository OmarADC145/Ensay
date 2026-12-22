import { randomBytes } from 'node:crypto'
import type { IncomingMessage } from 'node:http'
import { z } from 'zod'
import { inspectFlow, defaultFlow, targetSchema } from '../../packages/protocol/index.ts'
import { checkOwner, digest } from '../../packages/runner/boundary.ts'
import { parse, RequestError } from './http.ts'
import type { openStore } from './storage.ts'

export function authorization(
  store: ReturnType<typeof openStore>,
  lab: () => string,
  occupied: () => boolean,
) {
  const pending = new Map<string, { digest: string; until: number; attempts: number }>()
  let locked = false
  const stop = new AbortController()
  function close() {
    stop.abort()
    pending.clear()
  }
  async function handle(id: string, op: string, req: IncomingMessage, port: number) {
    if (locked || occupied())
      throw new RequestError(409, 'Wait for the current operation to finish.')
    locked = true
    try {
      const body =
        op === 'connect' ? await parse(req, targetSchema) : await parse(req, z.strictObject({}))
      const index = store.projects.findIndex((p) => p.id === id)
      const project = store.projects[index]
      if (!project) throw new RequestError(404, 'Unknown project.')
      if (
        !project.target &&
        (project.scenarios.length || store.runs.some((r) => r.projectId === id))
      )
        throw new RequestError(409, 'Create an empty project to connect an app.')
      if (op === 'challenge') {
        for (const [key, v] of pending)
          if (v.until < Date.now() || !store.projects.some((p) => p.id === key)) pending.delete(key)
        const token = randomBytes(32).toString('hex')
        pending.set(id, { digest: digest(token), attempts: 0, until: Date.now() + 600000 })
        return { token }
      }
      const target = op === 'connect' ? targetSchema.parse(body) : project.target
      if (!target || [port, 11434, Number(new URL(lab()).port)].includes(target.port))
        throw new RequestError(
          400,
          'Choose an application port distinct from ENSAY, its demo and Ollama.',
        )
      const challenge = pending.get(id)
      const key =
        op === 'connect'
          ? challenge && challenge.until > Date.now() && ++challenge.attempts <= 3
            ? challenge.digest
            : undefined
          : store.authority(id)
      if (!key) throw new RequestError(409, 'Generate a fresh marker first.')
      try {
        await checkOwner(target, key, stop.signal)
      } catch {
        throw new RequestError(
          422,
          'Could not verify /.well-known/ensay. Check the port and marker, with no redirects.',
        )
      }
      if (stop.signal.aborted || store.projects[index] !== project || occupied())
        throw new RequestError(409, 'State changed. Try again.')
      if (op === 'health') return { ok: true }
      const next = {
        ...project,
        target,
        flow: project.flow ?? (target.scope === 'inspect' ? inspectFlow : defaultFlow),
        fixed: false,
      }
      store.authorize(next, key)
      store.projects[index] = next
      pending.delete(id)
      return next
    } finally {
      locked = false
    }
  }
  return {
    handle,
    close,
    get busy() {
      return locked
    },
  }
}
