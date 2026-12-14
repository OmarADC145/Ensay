import { parseArgs } from 'node:util'
import { z } from 'zod'
import { completedRunSchema, redact } from '../evidence/index.ts'
import { answerFor, intentFor } from './index.ts'
import { ollama, readLocal } from './ollama.ts'

async function ask(signal: AbortSignal) {
  const { values, positionals } = parseArgs({
    options: {
      models: { type: 'boolean' },
      run: { type: 'string' },
      ollama: { type: 'string' },
      help: { type: 'boolean' },
    },
    allowPositionals: true,
  })
  if (values.help) {
    console.log(
      'node packages/model-adapters/ask.ts [--models] [--run ID] [--ollama NAME:TAG] "question"',
    )
    return
  }
  if (values.models) {
    const models = await ollama().models(signal)
    console.log(JSON.stringify({ models }))
    return
  }

  const question = z
    .string()
    .trim()
    .min(1)
    .max(256)
    .parse(positionals.join(' ') || 'summary')
  const port = z.coerce
    .number()
    .int()
    .min(1)
    .max(65535)
    .parse(process.env.ENSAY_PORT ?? process.env.PORT ?? '3000')
  const data = await readLocal(
    port,
    '/api/state',
    AbortSignal.any([signal, AbortSignal.timeout(5000)]),
  )
  const { runs } = z
    .object({
      runs: z.array(z.union([completedRunSchema, z.object({ status: z.literal('running') })])),
    })
    .parse(data)
  const completed = runs.filter((run) => run.status !== 'running')
  const i = values.run === undefined ? 0 : completed.findIndex((r) => r.id === values.run)
  const run = completed[i]
  if (!run) {
    console.error('No matching completed run. Run a scenario first or check the full run ID.')
    process.exitCode = 1
    return
  }
  const previous = completed.slice(i + 1).find((r) => r.projectId === run.projectId)

  let intent = intentFor(question)
  let modelResult
  if (values.ollama !== undefined && intent === 'help') {
    try {
      modelResult = await ollama(values.ollama).classify(question, signal)
      intent = modelResult.intent
    } catch {
      signal.throwIfAborted()
      console.error(
        'Local classification unavailable. Using rules. Check the model tag and Ollama local-only mode.',
      )
    }
  }
  const { answer, events } = answerFor(run, intent, previous)
  console.log(
    JSON.stringify(
      {
        run: run.id,
        previous: intent === 'compare' ? previous?.id : undefined,
        source: modelResult ? 'ollama' : 'rules',
        intent,
        elapsedMs: modelResult?.elapsedMs,
        outputTokens: modelResult?.outputTokens,
        answer: redact(answer),
        events: events.map((index) => ({
          index,
          ms: run.events[index].ms,
          message: redact(run.events[index].message),
        })),
      },
      null,
      2,
    ),
  )
}

if (import.meta.main) {
  const controller = new AbortController()
  process.once('SIGINT', () => controller.abort())
  ask(controller.signal).catch(() => {
    if (controller.signal.aborted) process.exitCode = 130
    else {
      console.error(
        'Could not read local data. Check --help, the running service and PORT. Model discovery requires local-only Ollama.',
      )
      process.exitCode = 1
    }
  })
}
