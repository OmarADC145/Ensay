import { syntheticService } from './disposable.ts'
import { outsideScope, type RunEvent, verbs } from '../protocol/index.ts'
import { chromium, type Page, type Browser } from 'playwright'
import { setTimeout as sleep } from 'node:timers/promises'
import { browserOrigin, checkOwner, transport } from './boundary.ts'
import {
  flowSchema,
  sampleValues,
  targetSchema,
  type Engine,
  type EngineContext,
  type Action,
  type Flow,
} from '../protocol/index.ts'

// Offline Chromium only receives responses supplied by the bounded Node transport.
// A synthetic origin prevents inheriting the application's real localhost origin.
const policy =
  "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; sandbox allow-scripts allow-same-origin"
async function audit(page: Page, ctx: EngineContext) {
  const { default: axe } = await import('axe-core')
  await page.evaluate(axe.source)
  const result = await page.evaluate(async () => {
    const report = await axe.run(document, { resultTypes: ['violations'] })
    return {
      failed: report.violations.map((v) => v.id).slice(0, 64),
      incomplete: report.incomplete.length,
    }
  })
  const rules = axe.getRules().filter((r) => result.failed.includes(r.ruleId))
  if (rules.length !== result.failed.length || !Number.isSafeInteger(result.incomplete))
    throw Error()
  ctx.emit({
    ms: 0,
    kind: 'check',
    assertion: 'local.v2.accessibility',
    message:
      'Final screen · ' +
      rules.length +
      ' accessibility rules flagged · ' +
      result.incomplete +
      ' incomplete',
    outcome: rules.length ? 'error' : 'ok',
  })
  for (const rule of rules)
    ctx.finding({
      id: 'axe-' + rule.ruleId,
      engine: 'Accessibility',
      event: ctx.run.events.length - 1,
      severity: 'medium',
      title: rule.help,
      detail:
        'Final screen · ' +
        rule.ruleId +
        ' may block access. Automated checks cover a subset of the interface.',
      advice: rule.description + ' Verify with keyboard and assistive technology.',
    })
}

type Observation = { index: number; status: number; field: boolean }
type Interaction = {
  skip?: number
  point?: { x: number; y: number }
  decision?: RunEvent['decision']
  sourceEvent?: number
}
async function perform(
  page: Page,
  action: Action,
  flow: Flow,
  observed: Map<string, Observation>,
  signal: AbortSignal,
): Promise<Interaction> {
  if (action.op === 'route') {
    await page.waitForURL((url) => url.origin === browserOrigin && url.pathname === action.path, {
      timeout: flow.patience,
    })
    return {}
  }
  if (action.op === 'response') {
    const end = performance.now() + flow.patience
    while (!observed.has(action.id) && performance.now() < end)
      await sleep(30, undefined, { signal })
    const event = observed.get(action.id)
    observed.delete(action.id)
    if (!event || event.status !== action.status || !event.field) throw Error('Response contract')
    return { sourceEvent: event.index }
  }
  if (action.op === 'visit' || action.op === 'reload') {
    const response =
      action.op === 'visit'
        ? await page.goto(browserOrigin + action.path, { waitUntil: 'load' })
        : await page.reload({ waitUntil: 'load' })
    if (!response?.ok()) throw Error()
    return {}
  }
  let locator = page.getByTestId(action.testId)
  let decision: Interaction['decision']
  if (action.op === 'choose') {
    const alt = page.getByTestId(action.alternative)
    const preferAlt = flow.persona === 'Returning'
    const first = preferAlt ? alt : locator,
      second = preferAlt ? locator : alt
    await first.or(second).first().waitFor({ state: 'attached' })
    const useFirst = await first.isVisible()
    decision = useFirst !== preferAlt ? 'primary' : 'alternative'
    locator = useFirst ? first : second
  }
  if (action.op === 'missing') {
    await locator.waitFor({ state: 'detached' })
    return {}
  }
  if (action.op === 'ifVisible')
    return (await locator.isVisible())
      ? { skip: 0, decision: 'take' }
      : { skip: action.skip, decision: 'skip' }
  await locator.waitFor({ state: 'visible' })
  if (action.op === 'contains') {
    await page.waitForFunction(
      ({ id, text }) => {
        const el = document.querySelector<HTMLElement>('[data-testid="' + id + '"]')
        return !!el?.innerText?.includes(text)
      },
      { id: action.testId, text: action.text },
    )
    if (!(await locator.isVisible())) throw Error()
  }
  if (action.op === 'fill') {
    if (
      !(await locator.evaluate(
        (el) =>
          el instanceof HTMLTextAreaElement ||
          (el instanceof HTMLInputElement && ['text', 'email', 'search'].includes(el.type)),
      ))
    )
      throw Error()
    await locator.fill(sampleValues[action.value])
  }
  if (action.op !== 'click' && action.op !== 'choose') return {}
  const box = await locator.boundingBox()
  for (let i = 0; i < (action.op === 'click' ? action.repeat : 1); i++) {
    const destination = await locator.evaluate((el) => el.closest('a')?.href)
    if (flow.profile === 'Keyboard') {
      let found = false
      for (let j = 0; j < 16; j++) {
        await page.keyboard.press('Tab')
        if (await locator.evaluate((el) => el === document.activeElement)) {
          found = true
          break
        }
      }
      if (!found) throw Error()
      await page.keyboard.press('Enter')
    } else if (flow.profile === 'Mobile') await locator.tap()
    else await locator.click()
    // Touch activation can return before a new document commits.
    if (destination && destination !== page.url() && destination.startsWith(browserOrigin + '/')) {
      await page.waitForURL(destination, { waitUntil: 'load' })
    }
    await page.waitForLoadState('load')
  }
  if (box) {
    const x = Math.round(box.x + box.width / 2),
      y = Math.round(box.y + box.height / 2)
    const viewport = page.viewportSize()
    if (viewport && x >= 0 && x < viewport.width && y >= 0 && y < viewport.height)
      return { point: { x, y }, decision }
  }
  return { decision }
}

async function drive(
  ctx: EngineContext,
  browser: Browser,
  flow: Flow,
  signal: AbortSignal,
  shared?: ReturnType<typeof transport>,
) {
  const { run, emit, finding } = ctx
  const target = run.target!
  const mobile = flow.profile === 'Mobile'
  const viewport = mobile ? { width: 390, height: 844 } : { width: 1160, height: 760 }
  const context = await browser.newContext({
    viewport,
    locale: 'en-US',
    timezoneId: 'UTC',
    javaScriptEnabled: target.scope !== 'inspect',
    isMobile: mobile,
    hasTouch: mobile,
    acceptDownloads: false,
    offline: true,
    permissions: [],
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
  })
  const stopPage = () => {
    void context.close().catch(() => {})
  }
  signal.addEventListener('abort', stopPage, { once: true })
  if (signal.aborted) {
    stopPage()
    signal.throwIfAborted()
  }
  const simulated = syntheticService()
  const observed = new Map<string, Observation>()
  const relay = shared ?? transport(target, signal, !!run.environment?.lowResource)
  let node: string | undefined
  let blocked = false,
    finished = false
  let total = 0
  const pending = new Set<Promise<void>>()
  function block() {
    if (finished || blocked || signal.aborted) return
    blocked = true
    emit({
      kind: 'network',
      ms: 0,
      node,
      outcome: 'error',
      message:
        'Request denied or unavailable. Check the origin, GET policy, redirect and resource limits.',
    })
  }
  await context.routeWebSocket('**/*', async (socket) => {
    block()
    await socket.close()
  })
  await context.route('**/*', (route) => {
    const task = (async () => {
      const req = route.request()
      const start = performance.now()
      const at = node
      try {
        if (
          blocked ||
          finished ||
          signal.aborted ||
          req.redirectedFrom() ||
          !['document', 'script', 'stylesheet', 'image', 'font', 'xhr', 'fetch'].includes(
            req.resourceType(),
          )
        )
          throw Error()
        const method = verbs.find((v) => v === req.method())
        if (!method) throw Error()
        const synthetic = req.url().startsWith(browserOrigin + '/__ensay/')
        if (
          synthetic &&
          (target.scope !== 'disposable' || !['xhr', 'fetch'].includes(req.resourceType()))
        )
          throw Error()
        if (flow.network === 'Slow') await sleep(240, undefined, { signal })
        const response = synthetic
          ? simulated(req.url(), method, req.postData())
          : await relay(req.url(), method)
        if (finished || signal.aborted) throw Error()
        const { status, body, mime } = response
        const duration = Math.round((performance.now() - start) * 10) / 10
        const ok = status >= 200 && status < 300
        if (!ok) total++
        const check = flow.nodes.find(
          (n) =>
            n.op === 'response' &&
            n.method === method &&
            browserOrigin + n.path === req.url() &&
            !observed.has(n.id),
        )
        if (check?.op === 'response') {
          let field = !check.field
          if (
            check.field &&
            body.length <= 65536 &&
            mime.split(';')[0].trim() === 'application/json'
          ) {
            try {
              const obj = JSON.parse(body.toString('utf8'))
              field = obj !== null && typeof obj === 'object' && Object.hasOwn(obj, check.field)
            } catch {
              field = false
            }
          }
          observed.set(check.id, { index: run.events.length, status, field })
        }
        if (!synthetic) ctx.sample({ ms: 0, latency: duration, ok })
        emit({
          ms: 0,
          kind: 'network',
          node: at,
          resource: req.resourceType() as RunEvent['resource'],
          method,
          endpoint: check?.id,
          httpStatus: status,
          duration,
          message:
            (synthetic ? 'Synthetic ' : '') + method + ' ' + req.resourceType() + ' → ' + status,
          outcome: ok ? 'ok' : 'error',
        })
        await route.fulfill({
          status,
          body,
          headers: {
            'content-type': mime,
            'x-content-type-options': 'nosniff',
            'referrer-policy': 'no-referrer',
            'x-dns-prefetch-control': 'off',
            'cache-control': 'no-store',
            'content-security-policy': response.policy ? policy + ', ' + response.policy : policy,
            'permissions-policy':
              'camera=(), microphone=(), geolocation=(), payment=(), usb=(), display-capture=()',
          },
        })
      } catch {
        block()
        await route.abort().catch(() => {})
      }
    })()
    pending.add(task)
    return task.finally(() => pending.delete(task))
  })
  const page = await context.newPage()
  context.on('page', (popup) => {
    block()
    void popup.close().catch(() => {})
  })
  page.on('dialog', (dialog) => {
    block()
    void dialog.dismiss().catch(() => {})
  })
  page.on('pageerror', () => {
    if (finished || signal.aborted) return
    emit({
      ms: 0,
      node,
      kind: 'console',
      message: 'Uncaught browser exception · details withheld',
      outcome: 'error',
    })
    if (!run.findings.some((f) => f.id === 'js-error'))
      finding({
        id: 'js-error',
        event: run.events.length - 1,
        severity: 'high',
        engine: 'Integrity',
        title: 'Uncaught exception',
        detail: 'An exception interrupted browser code.',
        advice: 'Repeat this step and inspect the application debugger locally.',
      })
  })
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !finished && !signal.aborted)
      emit({
        ms: 0,
        node,
        kind: 'console',
        message: 'Error logged by the application · details withheld',
        outcome: 'error',
      })
  })
  page.setDefaultTimeout(
    flow.persona === 'Impatient' ? Math.min(600, flow.patience) : flow.patience,
  )
  page.setDefaultNavigationTimeout(Math.max(3500, flow.patience))
  emit({
    ms: 0,
    kind: 'system',
    message:
      flow.profile +
      ' · ' +
      viewport.width +
      '×' +
      viewport.height +
      ' · ' +
      (target.scope ?? 'interact') +
      ' · ' +
      (flow.persona ?? 'Standard') +
      ' · ' +
      (flow.network ?? 'Online') +
      ' · ' +
      (target.screenshots ? 'masked snapshots' : 'no snapshots'),
    outcome: 'info',
  })
  try {
    let remaining = flow.actionBudget ?? 20
    for (let i = 0; i < flow.nodes.length; i++) {
      signal.throwIfAborted()
      if (blocked) break
      const action = flow.nodes[i]
      node = action.id
      remaining -= action.op === 'click' ? action.repeat : 1
      if (remaining < 0) {
        emit({
          ms: 0,
          kind: 'system',
          outcome: 'info',
          node,
          message: 'Session stopped at the action limit. Remaining checks were not tested.',
        })
        return 'inconclusive'
      }
      const pace = flow.persona === 'Beginner' ? 400 : flow.persona === 'Impatient' ? 10 : 70
      await sleep(pace + Math.round(Math.abs(Math.sin(flow.seed * 71 + i * 13)) * 120), undefined, {
        signal,
      })
      const start = performance.now()
      const assertion = 'local.v2.' + node
      const label = action.op + ' · ' + node
      emit({ ms: 0, node, kind: 'action', message: label, outcome: 'info' })
      let failed = false
      let result: Awaited<ReturnType<typeof perform>> = {}
      try {
        result = await perform(page, action, flow, observed, signal)
      } catch {
        failed = true
      }
      signal.throwIfAborted()
      if (blocked) break
      const duration = Math.round(performance.now() - start)
      if (new URL(page.url()).origin !== browserOrigin) {
        block()
        break
      }
      const shot = target.screenshots
        ? ctx.saveShot(
            await page.screenshot({
              animations: 'disabled',
              maskColor: '#69766e',
              mask: [
                page.locator('input, textarea, select, [contenteditable], [data-ensay-private]'),
              ],
            }),
          )
        : undefined
      const outcome = failed ? 'error' : action.op === 'ifVisible' ? 'info' : 'ok'
      emit({
        ms: 0,
        node,
        kind: 'check',
        outcome,
        assertion,
        duration,
        shot,
        point: result.point,
        decision: result.decision,
        sourceEvent: result.sourceEvent,
        message:
          label +
          (action.op === 'choose' && result.decision
            ? ' · ' +
              result.decision +
              ' visible option (' +
              (flow.persona === 'Returning' ? 'alternative' : 'primary') +
              ' preferred)'
            : '') +
          (failed
            ? ' · expectation not met'
            : result.skip
              ? ' · skipped ' + result.skip
              : ' · reached'),
      })
      const event = run.events.length - 1
      if (failed) {
        finding({
          id: assertion,
          event,
          engine: 'Integrity',
          severity: 'high',
          title: 'Task stopped at ' + node,
          detail:
            action.op +
            ' could not satisfy the configured condition within the action budget. The remaining steps were not tested.',
          advice:
            'Check the test ID, visible state, expected value and timing. Repeat with the same inputs after your change.',
        })
        break
      }
      if (
        !run.findings.some((f) => f.id === 'overflow') &&
        (await page.evaluate(
          () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
        ))
      )
        finding({
          id: 'overflow',
          event,
          engine: 'Visual',
          severity: 'low',
          title: 'Horizontal overflow',
          detail: 'The document exceeds the ' + viewport.width + ' px viewport.',
          advice:
            'Inspect wide content at this viewport. Confirm whether horizontal scrolling is intentional.',
        })
      i += result.skip ?? 0
      if (i === flow.nodes.length - 1 && flow.accessibility) await audit(page, ctx)
    }
    await Promise.all([...pending])
    if (blocked || pending.size) return 'inconclusive'
    if (total && !run.findings.some((f) => f.engine === 'Integrity')) {
      const event = run.events.findIndex((e) => e.kind === 'network' && e.outcome === 'error')
      if (event >= 0)
        finding({
          id: 'response-error',
          engine: 'Network',
          event,
          severity: 'medium',
          title: 'Unsuccessful response',
          detail: 'The application returned a non-success HTTP status.',
          advice:
            'Check the response status locally and confirm whether this behavior is expected.',
        })
    }
    return run.findings.length ? 'failed' : 'passed'
  } finally {
    finished = true
    signal.removeEventListener('abort', stopPage)
    await context.close().catch(() => {})
  }
}

function startBrowser() {
  return chromium.launch({
    executablePath: process.env.ENSAY_CHROMIUM,
    chromiumSandbox: true,
    timeout: 10000,
    args: [
      '--host-resolver-rules=MAP * ~NOTFOUND',
      '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
      '--disable-quic',
    ],
    proxy: { server: 'http://127.0.0.1:1', bypass: '<-loopback>' },
  })
}

// A single application team shares a Chromium process and one transport budget.
// Each participant still needs a valid grant and gets a fresh context and service.
export function applicationTeam(
  target: NonNullable<EngineContext['run']['target']>,
  signal: AbortSignal,
  low: boolean,
) {
  let browser: Promise<Browser> | undefined
  const shared = {
    browser: () => (browser ??= startBrowser()),
    relay: transport(target, signal, low),
  }
  const execute: Engine = (ctx) => visit(ctx, shared)
  return {
    execute,
    async close() {
      await browser?.then((b) => b.close()).catch(() => {})
    },
  }
}
export const localJourney: Engine = (ctx) => visit(ctx)
async function visit(
  ctx: EngineContext,
  shared?: { browser: () => Promise<Browser>; relay: ReturnType<typeof transport> },
): ReturnType<Engine> {
  const { target, flow } = ctx.run
  if (
    !ctx.authority ||
    !target ||
    !flow ||
    !flowSchema.safeParse(flow).success ||
    outsideScope(flow, target) ||
    !targetSchema.safeParse(target).success
  )
    return 'inconclusive'
  const stop = new AbortController()
  const signal = AbortSignal.any([ctx.signal, stop.signal])
  let browser: Browser | undefined
  const shutdown = () => {
    if (!shared) void browser?.close().catch(() => {})
  }
  let reason = 'Ownership marker is missing or changed. Check the port and reconnect.'
  try {
    await checkOwner(target, ctx.authority, signal)
    reason = 'Could not start isolated Chromium. Verify browser installation and sandbox support.'
    browser = await (shared ? shared.browser() : startBrowser())
    ctx.run.browser = 'Chromium ' + browser.version()
    signal.addEventListener('abort', shutdown, { once: true })
    signal.throwIfAborted()
    reason =
      'Browser stopped before all checks completed. Review application scope and time budgets.'
    return await drive(ctx, browser, flow, signal, shared?.relay)
  } catch {
    if (ctx.signal.aborted) return 'cancelled'
    ctx.emit({ ms: 0, kind: 'system', outcome: 'error', message: reason })
    return 'inconclusive'
  } finally {
    signal.removeEventListener('abort', shutdown)
    stop.abort()
    if (!shared) await browser?.close().catch(() => {})
  }
}
