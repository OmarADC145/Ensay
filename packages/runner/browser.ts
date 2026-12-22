import { setTimeout as sleep } from 'node:timers/promises'
import type { Page, Browser } from 'playwright'
import axe from 'axe-core'
import { allowedRequest, policy } from '../../apps/demo/index.ts'
import { labels, type EngineContext, type Step } from '../protocol/index.ts'

async function audit(page: Page, ctx: EngineContext, step: Step) {
  await page.evaluate(axe.source)
  const result = await page.evaluate(async () => {
    const report = await axe.run(document, { resultTypes: ['violations'] })
    return {
      violations: report.violations.map((r) => ({ id: r.id, help: r.help, count: r.nodes.length })),
      checked: report.passes.length,
      manual: report.incomplete.length,
    }
  })
  ctx.emit({
    ms: 0,
    kind: 'check',
    outcome: result.violations.length ? 'error' : 'ok',
    step,
    assertion: 'orbit.v1.accessibility',
    message: `axe-core · ${result.checked} rules passed · ${result.violations.length} flagged · ${result.manual} incomplete`,
  })
  const event = ctx.run.events.length - 1
  for (const item of result.violations) {
    ctx.finding({
      event,
      engine: 'Accessibility',
      id: 'axe-' + item.id,
      title: item.help,
      severity: 'medium',
      detail: `axe-core flagged ${item.count} element(s) in the final view.`,
      advice: 'Review the ' + item.id + ' rule manually and repeat with keyboard navigation.',
    })
  }
}

class StepError extends Error {}

async function activate(page: Page, id: string, ctx: EngineContext) {
  const target = page.locator('#' + id)
  if (!(await target.isVisible()) || !(await target.isEnabled()))
    throw new StepError('control unavailable')
  if (ctx.run.scenario.profile === 'Keyboard') {
    for (let n = 0; n < 8; n++) {
      await page.keyboard.press('Tab')
      if (await target.evaluate((el) => document.activeElement === el)) {
        await page.keyboard.press('Enter')
        return
      }
    }
    throw new StepError('unreachable by keyboard')
  }
  if (ctx.run.scenario.profile === 'Mobile') await target.tap()
  else await target.click()
}

export async function navigate(browser: Browser, ctx: EngineContext) {
  const { lab, run, signal, emit, finding } = ctx
  const { profile, network, steps, seed, accessibility } = run.scenario
  const mobile = profile === 'Mobile'
  const viewport = mobile ? { width: 390, height: 844 } : { width: 1160, height: 760 }
  const context = await browser.newContext({
    viewport,
    isMobile: mobile,
    hasTouch: mobile,
    locale: 'en-US',
    timezoneId: 'UTC',
    colorScheme: 'light',
    reducedMotion: 'reduce',
    acceptDownloads: false,
    serviceWorkers: 'block',
    permissions: [],
  })
  let step: Step = 'visit'
  let orderStatus = 0
  let blocked = false
  function reportBlock(message: string) {
    if (!blocked && !signal.aborted) {
      emit({ ms: 0, step, kind: 'network', outcome: 'error', message })
    }
    blocked = true
  }
  // Fulfill only verified resources from this process's own fixture server. Never
  // let the browser follow a redirect after the initial allowlist decision.
  await context.routeWebSocket('**/*', (socket) => socket.close())
  await context.route('**/*', async (route) => {
    try {
      const request = route.request()
      const url = new URL(request.url())
      const orders = url.pathname === '/api/orders'
      if (!allowedRequest(request.url(), lab, request.method()) || url.pathname === '/api/stock') {
        reportBlock('A request outside the demo policy was blocked.')
        return await route.abort()
      }
      if (orders && network === 'Offline on submit') {
        emit({
          ms: 0,
          step,
          kind: 'network',
          message: 'POST /api/orders · offline fault injected',
          outcome: 'error',
        })
        return await route.abort('internetdisconnected')
      }
      if (network === 'Slow') await sleep(250, undefined, { signal })
      signal.throwIfAborted()
      const start = performance.now()
      const response = await route.fetch({ maxRedirects: 0, timeout: 3000 })
      signal.throwIfAborted()
      const status = response.status()
      if (status >= 300 && status < 400) {
        reportBlock('A redirect was blocked by the demo policy.')
        return await route.abort()
      }
      if (orders) orderStatus = status
      if (orders || url.pathname === '/') {
        const duration = Math.round(performance.now() - start)
        emit({
          ms: 0,
          step,
          kind: 'network',
          httpStatus: status,
          message: `${request.method()} ${url.pathname} → ${status}`,
          outcome: response.ok() ? 'ok' : 'error',
          duration,
        })
      }
      if (url.pathname === '/') {
        const headers = response.headers()
        const good =
          headers['content-security-policy'] === policy &&
          headers['x-content-type-options'] === 'nosniff' &&
          !headers['set-cookie']
        emit({
          ms: 0,
          step,
          kind: 'check',
          assertion: 'orbit.v1.policy',
          message: 'Passive check · CSP, nosniff and cookie policy',
          outcome: good ? 'ok' : 'error',
        })
        if (!good && !run.findings.some((f) => f.id === 'fixture-policy'))
          finding({
            id: 'fixture-policy',
            title: 'Demo response policy changed',
            severity: 'medium',
            engine: 'Security',
            event: run.events.length - 1,
            detail: 'Unexpected CSP, MIME sniffing policy or cookie on the storefront response.',
            advice: 'Review the response policy against the repository fixture.',
          })
      }
      await route.fulfill({ response })
    } catch {
      // A closed context may already have cancelled this route. Never retry outside the lab.
      reportBlock('An in-scope demo request timed out or failed.')
      await route.abort().catch(() => {})
    }
  })
  const page = await context.newPage()
  page.setDefaultTimeout(5000)
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return
    // Never copy arbitrary console text, exception payloads, headers or bodies.
    const safe = ['Order API unavailable', 'Order API rejected checkout'].includes(msg.text())
    emit({
      ms: 0,
      step,
      kind: 'console',
      message: safe ? msg.text() : 'Browser reported a console error',
      outcome: 'error',
    })
  })
  page.on('pageerror', () => {
    emit({
      ms: 0,
      step,
      kind: 'console',
      message: 'Uncaught page exception · details withheld',
      outcome: 'error',
    })
    if (!run.findings.some((f) => f.id === 'js-error'))
      finding({
        id: 'js-error',
        engine: 'Integrity',
        severity: 'high',
        event: run.events.length - 1,
        title: 'JavaScript exception',
        detail: 'Chromium observed an uncaught exception during the scenario.',
        advice: 'Reproduce locally and inspect the page debugger.',
      })
  })
  emit({
    ms: 0,
    kind: 'system',
    message: `${profile} · ${viewport.width}×${viewport.height} · ${network}`,
    outcome: 'info',
  })
  let quantity = 0
  const address = lab + '/?fixed=' + Number(run.fixed)
  const qty = async () => Number(await page.locator('#qty').textContent())
  const stage = () => page.locator('#details').getAttribute('data-stage')
  let previous: Step | undefined
  for (const [i, current] of steps.entries()) {
    step = current
    const think = 300 + Math.round(Math.abs(Math.sin(713 * seed + i * 37)) * 175)
    await sleep(think, undefined, { signal })
    const started = performance.now()
    emit({ ms: 0, kind: 'action', message: labels[step], step, outcome: 'info' })
    let issue = ''
    try {
      switch (step) {
        case 'visit':
          await page.goto(address)
          if ((await stage()) !== 'visit' || (await qty()) !== quantity)
            throw new StepError('storefront unavailable')
          break
        case 'add':
          if (quantity === 9) throw new StepError('cart limit reached')
          await activate(page, 'add', ctx)
          quantity++
          if ((await qty()) !== quantity) throw new StepError('quantity did not increase')
          break
        case 'cart':
          await activate(page, 'cart', ctx)
          if ((await stage()) !== 'cart' || (await qty()) !== quantity)
            throw new StepError('cart contents changed')
          break
        case 'reload': {
          const prior = await stage()
          await page.reload()
          if ((await qty()) !== quantity || (await stage()) !== prior)
            throw new StepError('state not restored')
          break
        }
        case 'checkout':
          await activate(page, 'checkout', ctx)
          if ((await stage()) !== 'checkout' || !quantity)
            throw new StepError('checkout unavailable')
          break
        case 'submit':
          orderStatus = 0
          await activate(page, 'submit', ctx)
          await page.locator('#receipt, #result.error').waitFor()
          if (orderStatus !== 201)
            throw new StepError(
              orderStatus ? `HTTP ${orderStatus} · expected 201` : 'no response · expected 201',
            )
          quantity = 0
          break
        case 'confirm':
          if (
            (await stage()) !== 'confirm' ||
            (await page.locator('#receipt').textContent()) !== 'ORBIT-001' ||
            (await qty()) !== 0
          )
            throw new StepError('receipt missing')
          break
      }
    } catch (error) {
      if (!(error instanceof StepError)) throw error
      issue = error.message
    }
    if (blocked) throw new Error('Browser request blocked')
    const duration = Math.round(performance.now() - started)
    await page.evaluate(async () => {
      await document.fonts.ready
    })
    const png = await page.screenshot({
      type: 'png',
      animations: 'disabled',
      mask: [page.locator('input,textarea,select,[contenteditable]')],
    })
    signal.throwIfAborted()
    emit({
      ms: 0,
      step,
      kind: 'check',
      message: labels[step] + (issue ? ' · ' + issue : ''),
      duration,
      outcome: issue ? 'error' : 'ok',
      assertion: 'orbit.v1.' + step,
      shot: ctx.saveShot(png),
    })
    const event = run.events.length - 1
    if (
      issue &&
      !(
        step === 'confirm' &&
        previous === 'submit' &&
        run.findings.some((f) => f.id === 'checkout-contract' || f.id === 'network-offline')
      )
    ) {
      if (step === 'submit' && orderStatus === 422) {
        finding({
          id: 'checkout-contract',
          engine: 'Integrity',
          event,
          severity: 'high',
          title: 'Checkout rejected · HTTP 422',
          detail: 'POST /api/orders returned 422 instead of 201. The order was not confirmed.',
          advice:
            'Review the order payload against the required sku field. Apply the demo fix and repeat the same journey.',
        })
      } else if (
        step === 'submit' &&
        network === 'Offline on submit' &&
        issue.startsWith('no response')
      ) {
        finding({
          id: 'network-offline',
          engine: 'Network',
          event,
          severity: 'medium',
          title: 'Checkout interrupted by network fault',
          detail: 'The offline scenario blocked the order request. No confirmation was observed.',
          advice: 'Select Online and repeat with the same variant to test recovery.',
        })
      } else {
        finding({
          id: 'step-' + step,
          engine: 'Integrity',
          event,
          severity: 'medium',
          title: labels[step] + ' failed',
          detail: issue,
          advice:
            'Check the preceding step and screenshot. Confirm the action is available on this screen.',
        })
      }
    }
    if (
      (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) &&
      !run.findings.some((f) => f.id === 'overflow')
    ) {
      finding({
        id: 'overflow',
        engine: 'Visual',
        event,
        severity: 'low',
        title: 'Horizontal overflow',
        detail: `Document exceeds ${viewport.width} CSS pixels.`,
        advice: 'Review responsive widths for this viewport.',
      })
    }
    if (issue && !(step === 'submit' && steps[i + 1] === 'confirm')) break
    previous = step
  }
  if (accessibility) await audit(page, ctx, step)
  else
    emit({
      ms: 0,
      kind: 'system',
      message: 'Accessibility scan skipped by scenario',
      outcome: 'info',
    })
  if (blocked) throw new Error('Browser request blocked')
  await context.close()
}
