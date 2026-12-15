import { parseArgs } from 'node:util'
import { rehearse } from '../packages/runner/recovery.ts'

const stop = new AbortController()
const cancel = () => stop.abort()
process.once('SIGINT', cancel)
process.once('SIGTERM', cancel)
try {
  const { values } = parseArgs({
    options: {
      requests: { type: 'string', default: '36' },
      concurrency: { type: 'string', default: '2' },
    },
  })
  const number = (value: string) => (/^\d{1,2}$/.test(value) ? Number(value) : NaN)
  const report = await rehearse(
    { requests: number(values.requests), concurrency: number(values.concurrency) },
    stop.signal,
  )
  console.log(JSON.stringify(report, null, 2))
  if (report.status !== 'completed') process.exitCode = 1
} catch (error) {
  if (stop.signal.aborted) console.error('Recovery experiment cancelled.')
  else if (error instanceof RangeError || error instanceof TypeError)
    console.error('Recovery experiment incomplete. Use only --requests 6–96 --concurrency 1–4.')
  else if (error instanceof Error && ['AbortError', 'TimeoutError'].includes(error.name))
    console.error('Recovery experiment incomplete. The time budget expired.')
  else console.error('Recovery experiment incomplete. Check memory and loopback availability.')
  process.exitCode = stop.signal.aborted ? 130 : 1
} finally {
  process.off('SIGINT', cancel)
  process.off('SIGTERM', cancel)
}
