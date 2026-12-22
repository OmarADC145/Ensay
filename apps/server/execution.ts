import { capacity } from '../../packages/runner/swarm.ts'
import { applicationTeam } from '../../packages/runner/local.ts'
import { securityScenario } from '../../packages/protocol/security.ts'
import { randomUUID } from 'node:crypto'
import { execute } from '../../packages/runner/index.ts'
import { redact } from '../../packages/evidence/index.ts'
import {
  outsideScope,
  localScenario,
  type Run,
  type RunInput,
} from '../../packages/protocol/index.ts'
import type { openStore } from './storage.ts'
import { RequestError } from './http.ts'

type Store = ReturnType<typeof openStore>

function createJob(
  run: Run,
  lab: string,
  store: Store,
  notify: (runId?: string) => void,
  executor = execute,
  parent?: AbortSignal,
) {
  const controller = new AbortController()
  const stop = () => controller.abort()
  parent?.addEventListener('abort', stop, { once: true })
  if (parent?.aborted) stop()
  let failure = ''
  function fail(reason: string) {
    if (controller.signal.aborted) return
    failure = reason
    controller.abort()
  }
  const started = performance.now()
  const elapsed = () => Math.round(performance.now() - started)
  const timeout = setTimeout(() => fail('Execution exceeded the 60 second limit.'), 60_000)
  let images = 0
  let dirty = false
  const checkpoint = setInterval(
    () => {
      if (!dirty) return
      dirty = false
      run.duration = elapsed()
      try {
        store.saveRun(run)
      } catch {
        fail('Unable to save run. Check free disk space.')
      }
      notify(run.id)
    },
    run.environment?.lowResource ? 500 : 200,
  )
  function system(message: string) {
    run.events.push({ kind: 'system', ms: run.duration, outcome: 'error', message })
  }
  async function work() {
    let status: Exclude<Run['status'], 'running'> = 'inconclusive'
    try {
      status = controller.signal.aborted
        ? 'cancelled'
        : await executor({
            run,
            lab,
            authority: store.authority(run.projectId),
            signal: controller.signal,
            emit(event) {
              if (run.events.length >= 510) return fail('Event budget exceeded.')
              run.events.push({
                ...event,
                message: redact(event.message).slice(0, 4096),
                ms: elapsed(),
              })
              dirty = true
            },
            sample(sample) {
              if (run.samples.length >= 2048) return fail('Sample budget exceeded.')
              run.samples.push({ ...sample, ms: elapsed() })
              dirty = true
            },
            finding(f) {
              if (run.findings.length >= 256) return fail('Finding budget exceeded.')
              if (!run.events[f.event]) return fail('Engine reported a finding without evidence.')
              run.findings.push({
                ...f,
                title: redact(f.title),
                detail: redact(f.detail),
                advice: redact(f.advice),
              })
              dirty = true
            },
            saveShot(png) {
              if (++images > 16 || png.length > 1024 * 1024) {
                fail('Screenshot budget exceeded.')
                throw new Error('Screenshot budget exceeded')
              }
              return store.putShot(run.id, png)
            },
          })
    } catch {
      fail('Engine stopped unexpectedly. Check the local lab and browser installation.')
    } finally {
      parent?.removeEventListener('abort', stop)
      clearInterval(checkpoint)
      clearTimeout(timeout)
    }
    run.duration = elapsed()
    if (failure) {
      run.status = 'inconclusive'
      system(failure)
    } else if (controller.signal.aborted) {
      run.status = 'cancelled'
      run.events.push({
        kind: 'system',
        ms: run.duration,
        outcome: 'info',
        message: 'Run cancelled.',
      })
    } else {
      run.status = status
    }
    try {
      store.saveRun(run)
    } catch {
      run.status = 'inconclusive'
      system('Could not persist the final result. Check free disk space.')
      console.error(JSON.stringify({ level: 'error', run: run.id, event: 'persistence-failed' }))
    }
  }
  return { run, controller, finished: work() }
}

function createTeam(runs: Run[], lab: string, store: Store, notify: (id?: string) => void) {
  const run = runs[0]
  const slots = run.environment!.team!.slots
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 60000)
  const group = applicationTeam(run.target!, controller.signal, run.environment!.lowResource)
  const queue = [...runs]
  async function worker() {
    for (let item = queue.shift(); item; item = queue.shift()) {
      item.started = Date.now()
      item.events.push({
        kind: 'system',
        ms: 0,
        outcome: 'info',
        message:
          'App swarm · ' +
          item.scenario.profile +
          ' · ' +
          slots +
          ' simultaneous slots · shared GET budget',
      })
      notify()
      await createJob(item, lab, store, notify, group.execute, controller.signal).finished
      notify()
    }
  }
  const finished = Promise.all(Array.from({ length: slots }, worker)).finally(async () => {
    clearTimeout(timeout)
    controller.abort()
    await group.close()
  })
  return { run, controller, finished }
}

export function scheduler(store: Store, labUrl: () => string, notify: (runId?: string) => void) {
  let active: ReturnType<typeof createJob> | ReturnType<typeof createTeam> | undefined
  let closed = false
  return {
    start(input: RunInput) {
      const lab = labUrl()
      if (closed) throw new RequestError(503, 'Server shutting down.')
      if (active) throw new RequestError(409, 'Another run is active. Wait or cancel it first.')
      const project = store.projects.find((p) => p.id === input.projectId)
      if (!project) throw new RequestError(404, 'Project not found.')
      const source = store.runs.find((r) => r.id === input.replay && r.projectId === project.id)
      if (input.replay !== undefined && !source)
        throw new RequestError(404, 'Replay source not found in this project.')
      const engine = source?.engine ?? input.engine
      const securityRevision = source ? source.securityRevision : input.securityRevision
      if (
        (engine === 'security') !== !!securityRevision ||
        (input.securityRevision && input.securityRevision !== securityRevision) ||
        (engine === 'security' &&
          (input.flow ||
            input.expectedTarget ||
            JSON.stringify(input.scenario) !== JSON.stringify(securityScenario)))
      )
        throw new RequestError(
          400,
          'Select a built-in security revision without a target or custom flow.',
        )
      const flow = source ? source.flow : input.flow
      const target = project.target
      if (
        (engine === 'local') !== !!target ||
        !!target !== !!flow ||
        (source?.target && JSON.stringify(source.target) !== JSON.stringify(target)) ||
        (input.expectedTarget && JSON.stringify(input.expectedTarget) !== JSON.stringify(target))
      )
        throw new RequestError(
          409,
          'Project, flow or revision changed. Review the configuration and start a new run.',
        )
      if (target && [11434, Number(new URL(lab).port)].includes(target.port))
        throw new RequestError(409, 'Reserved port in use.')
      if (flow && target && outsideScope(flow, target))
        throw new RequestError(
          403,
          'Scenario exceeds project permissions. Edit the flow or reconnect with the intended scope.',
        )
      if (target?.scope === 'disposable' && !input.expectedTarget)
        throw new RequestError(409, 'Explicit disposable target selection required.')
      if (input.team && (!flow || !target || source || !input.expectedTarget || engine !== 'local'))
        throw new RequestError(
          400,
          'A team requires an explicitly selected connected app and a fresh scenario.',
        )
      const team = input.team ? { id: randomUUID(), slots: capacity(input.team) } : undefined
      const commit = process.env.ENSAY_COMMIT
      const run: Run = {
        ...(target ? { target, flow } : {}),
        environment: {
          runner: '2.1',
          ...(team ? { team } : {}),
          platform: process.platform,
          arch: process.arch,
          node: process.version,
          lowResource: process.env.ENSAY_LOW_RESOURCE === '1',
          commit: commit && /^[0-9a-f]{40}$/.test(commit) ? commit : null,
        },
        version: 1,
        id: randomUUID(),
        projectId: project.id,
        scenario: flow ? localScenario(flow) : (source?.scenario ?? input.scenario),
        ...(securityRevision ? { securityRevision } : {}),
        fixed: securityRevision
          ? securityRevision === 'corrected'
          : (source?.fixed ?? project.fixed),
        engine,
        status: 'running',
        started: Date.now(),
        duration: 0,
        browser: '',
        events: [],
        findings: [],
        samples: [],
      }
      if (team && flow) {
        const profiles = ['Desktop', 'Mobile', 'Keyboard'] as const
        const batch: Run[] = [
          run,
          ...profiles
            .filter((p) => p !== flow.profile)
            .map((profile) => {
              const variant = { ...flow, profile }
              return {
                ...run,
                id: randomUUID(),
                flow: variant,
                scenario: localScenario(variant),
                findings: [],
                events: [],
                samples: [],
              }
            }),
        ]
        store.runs = store.insertRun(batch, store.retention)
        store.runs.splice(0, batch.length, ...batch)
        active = createTeam(batch, lab, store, notify)
      } else {
        store.runs = store.insertRun(run, store.retention)
        store.runs[0] = run
        active = createJob(run, lab, store, notify)
      }
      void active.finished.then(() => {
        active = undefined
        notify()
      })
      notify()
      return run
    },
    cancel() {
      if (!active) throw new RequestError(409, 'No active run.')
      active.controller.abort()
    },
    async close() {
      closed = true
      active?.controller.abort()
      await active?.finished
    },
    get busy() {
      return !!active
    },
  }
}
