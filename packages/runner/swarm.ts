import { availableParallelism } from 'node:os'
import type { BrowserContext, Page } from 'playwright'
import {
  agents,
  profiles,
  type Agent,
  type Pace,
  type Swarm,
  type Observation,
  type AgentTrace,
} from '../protocol/swarm.ts'

export function capacity(
  pace: Pace,
  cores = availableParallelism(),
  memory = process.availableMemory(),
) {
  if (pace === 'off') return 0
  if (pace === 'eco' || process.env.ENSAY_LOW_RESOURCE === '1' || memory < 768 * 1024 ** 2) return 1
  return Math.max(1, Math.min(cores, memory < 1536 * 1024 ** 2 ? 2 : 3))
}
async function walk(page: Page, agent: Agent, signal: AbortSignal): Promise<Observation[]> {
  if (agent === 'keyboard') {
    let count = 0,
      missed = 0
    for (let i = 0; i < 12; i++) {
      signal.throwIfAborted()
      await page.keyboard.press('Tab')
      const state = await page.evaluate(() => {
        const a = document.activeElement
        if (!a || a === document.body || a === document.documentElement) return 'end'
        const r = a.getBoundingClientRect()
        return r.width > 0 &&
          r.height > 0 &&
          r.left < innerWidth &&
          r.top < innerHeight &&
          r.bottom > 0 &&
          r.right > 0 &&
          getComputedStyle(a).visibility === 'visible'
          ? 'visible'
          : 'outside'
      })
      if (state === 'end') break
      count++
      if (state === 'outside') missed++
    }
    return [{ test: 'focus', unit: 'controls', value: missed, sample: count }]
  }
  const { overflow, count, issues } = await page.evaluate((enlarge) => {
    const blocks = Array.from(
      document.querySelectorAll<HTMLElement>(
        enlarge
          ? 'h1,h2,h3,p,li,button,label,a,summary'
          : 'a[href],button,select,input:not([type=hidden]),textarea,summary,[role=button]',
      ),
    ).slice(0, 100)
    if (enlarge) {
      const sizes = blocks.map((el) => parseFloat(getComputedStyle(el).fontSize))
      blocks.forEach((el, i) =>
        el.style.setProperty('font-size', Math.min(sizes[i] * 2, 256) + 'px', 'important'),
      )
    }
    let count = 0,
      issues = 0
    for (const el of blocks) {
      const r = el.getBoundingClientRect(),
        s = getComputedStyle(el)
      if (!r.width || !r.height || s.visibility === 'hidden') continue
      if (enlarge && (!el.textContent?.trim() || !el.clientWidth || !el.clientHeight)) continue
      count++
      if (
        enlarge
          ? (/^(hidden|clip)$/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 1) ||
            (/^(hidden|clip)$/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1)
          : r.width < 24 || r.height < 24
      )
        issues++
    }
    return {
      overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth),
      count,
      issues,
    }
  }, agent === 'reader')
  return [
    { test: 'overflow', value: overflow, unit: 'px', sample: profiles[agent].width },
    {
      test: agent === 'reader' ? 'clip' : 'tap',
      value: issues,
      sample: count,
      unit: agent === 'reader' ? 'blocks' : 'controls',
    },
  ]
}

// All pages share only the isolated inspection context. There is no navigation,
// request dispatch, tool calling, HTML serialization or execution of site scripts.
export async function swarm(
  context: BrowserContext,
  pace: Pace,
  mount: (page: Page) => Promise<void>,
  signal: AbortSignal,
  onUpdate?: (state: Swarm) => void,
) {
  const parallelism = capacity(pace)
  if (!parallelism) return
  const result: Swarm = { version: 1, parallelism, peak: 0, agents: [] }
  const start = performance.now()
  const now = () => Math.round(performance.now() - start)
  const queue = [...agents]
  async function worker() {
    for (let agent = queue.shift(); agent; agent = queue.shift()) {
      signal.throwIfAborted()
      const trace: AgentTrace = { agent, startMs: now(), state: 'running', checks: [] }
      result.agents.push(trace)
      result.peak = Math.max(result.peak, result.agents.filter((t) => t.state === 'running').length)
      onUpdate?.(result)
      let page: Page | undefined
      try {
        page = await context.newPage()
        await page.setViewportSize({ width: profiles[agent].width, height: 800 })
        await mount(page)
        signal.throwIfAborted()
        trace.checks = await walk(page, agent, signal)
        trace.state = trace.checks.some((v) => v.value > 0)
          ? 'review'
          : trace.checks.some((v) => v.sample === 0)
            ? 'inconclusive'
            : 'clear'
      } catch {
        signal.throwIfAborted()
        trace.state = 'inconclusive'
      } finally {
        await page?.close().catch(() => {})
        trace.endMs = now()
        onUpdate?.(result)
      }
    }
  }
  await Promise.all(Array.from({ length: parallelism }, worker))
  signal.throwIfAborted()
  return result
}
