import { randomUUID } from 'node:crypto'
import { execute } from '../../packages/runner/index.ts'
import { redact } from '../../packages/evidence/index.ts'
import type { Run, RunInput } from '../../packages/protocol/index.ts'
import type { openStore } from './storage.ts'
import { RequestError } from './http.ts'

type Store = ReturnType<typeof openStore>

function createJob(run: Run, lab: string, store: Store, notify: () => void) {
  const controller = new AbortController()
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
  const checkpoint = setInterval(() => {
    if (!dirty) return
    dirty = false
    run.duration = elapsed()
    try {
      store.saveRun(run)
    } catch {
      fail('Unable to save run. Check free disk space.')
    }
    notify()
  }, 200)
  function system(message: string) {
    run.events.push({ kind: 'system', ms: run.duration, outcome: 'error', message })
  }
  async function work() {
    let status: Exclude<Run['status'], 'running'> = 'inconclusive'
    try {
      status = await execute({
        run,
        lab,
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

export function scheduler(store: Store, lab: string, notify: () => void) {
  let active: ReturnType<typeof createJob> | undefined
  let closed = false
  return {
    start(input: RunInput) {
      if (closed) throw new RequestError(503, 'Server shutting down.')
      if (active) throw new RequestError(409, 'Another run is active. Wait or cancel it first.')
      const project = store.projects.find((p) => p.id === input.projectId)
      if (!project) throw new RequestError(404, 'Project not found.')
      const source = store.runs.find((r) => r.id === input.replay && r.projectId === project.id)
      if (input.replay !== undefined && !source)
        throw new RequestError(404, 'Replay source not found in this project.')
      const run: Run = {
        version: 1,
        id: randomUUID(),
        projectId: project.id,
        scenario: source?.scenario ?? input.scenario,
        fixed: source?.fixed ?? project.fixed,
        engine: source?.engine ?? input.engine,
        status: 'running',
        started: Date.now(),
        duration: 0,
        browser: '',
        events: [],
        findings: [],
        samples: [],
      }
      store.runs = store.insertRun(run, store.retention)
      store.runs[0] = run
      active = createJob(run, lab, store, notify)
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
