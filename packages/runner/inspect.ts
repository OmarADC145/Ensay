import { swarm } from './swarm.ts'
import type { Pace, Swarm } from '../protocol/swarm.ts'
import type { staticSite } from './archive.ts'
import { createHmac, randomBytes } from 'node:crypto'
import { chromium, type Page } from 'playwright'
import type { PageReport, WebsiteMode } from '../protocol/connect.ts'
import { InspectionError, pageTransport, website } from './public-https.ts'

// Compare the final address within this server lifetime without exporting the page path.
const pageKey = randomBytes(32)
function pageLink(raw: string, site: URL) {
  try {
    if (raw.length > 180 || raw.startsWith('#') || /[?#%\\@]/.test(raw)) return
    const url = website(new URL(raw, site).href)
    if (
      url.origin === site.origin &&
      url.pathname !== site.pathname &&
      /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:products?|collections?|pages?|blogs?|articles?|about|contact|news|shop|docs|faq|help|policies|category|post|posts)(?:\/[\w-]+){0,4}\/?$/i.test(
        url.pathname,
      )
    )
      return url.pathname
  } catch {
    /* A blocked link is not an observed error. */
  }
}

export async function inspectWebsite(
  input: string,
  mode: WebsiteMode,
  signal: AbortSignal,
  stage?: (value: string) => void,
  archive?: ReturnType<typeof staticSite>,
  pace: Pace = 'off',
  team?: (value: Swarm) => void,
): Promise<PageReport> {
  if (archive && mode !== 'page') throw new InspectionError('Use Page review for a ZIP.')
  if (archive?.theme) {
    signal.throwIfAborted()
    return {
      version: 1,
      source: 'archive',
      mode,
      domain: '',
      created: Date.now(),
      bytes: 0,
      status: 0,
      headersMs: 0,
      durationMs: 0,
      requests: 0,
      redirects: 0,
      limited: true,
      theme: archive.theme,
    }
  }
  if (!archive) stage?.('Checking the address and reading the public response')
  const transport = pageTransport(signal)
  const { url, reply, redirects } = archive
    ? {
        url: new URL('https://archive.invalid/index.html'),
        reply: {
          body: archive.body,
          status: 200,
          type: 'text/html',
          bytes: Buffer.byteLength(archive.body),
          headersMs: 0,
          durationMs: 0,
        },
        redirects: 0,
      }
    : await transport.document(input, mode === 'json')
  const { status, body, type, bytes, headersMs, durationMs } = reply
  if (status !== 200) {
    if ([401, 403, 429].includes(status))
      throw new InspectionError(
        'HTTP ' +
          status +
          ' · Access restricted. ENSAY stopped. Use a publicly visible page without a password or sign-in.',
      )
    throw new InspectionError(
      'HTTP ' + status + ' · The page was unavailable. Check the address before trying again.',
    )
  }
  const report: PageReport = {
    version: 1,
    mode,
    domain: archive ? '' : url.hostname,
    source: archive ? 'archive' : undefined,
    status: archive ? 0 : status,
    created: Date.now(),
    bytes,
    headersMs,
    durationMs,
    redirects,
    requests: transport.calls,
  }
  if (mode === 'json') {
    if (type !== 'application/json' && !/^application\/[a-z0-9.-]+\+json$/.test(type))
      throw new InspectionError(
        'Expected a public JSON endpoint. Choose Page review for a storefront.',
      )
    stage?.('Validating the JSON response')
    let value: unknown
    try {
      value = JSON.parse(body)
    } catch {
      throw new InspectionError('The server returned invalid JSON.')
    }
    report.json = Array.isArray(value)
      ? { shape: 'array', entries: value.length }
      : value !== null && typeof value === 'object'
        ? { shape: 'object', entries: Object.keys(value).length }
        : { shape: 'scalar', entries: 1 }
    if (
      value &&
      typeof value === 'object' &&
      'namespaces' in value &&
      Array.isArray(value.namespaces) &&
      value.namespaces.includes('wp/v2')
    )
      report.platform = 'WordPress'
    return report
  }
  if (type !== 'text/html' || !body.trim())
    throw new InspectionError(
      'Expected a public HTML page. For a JSON endpoint choose Public JSON.',
    )
  if (
    /(?:cdn\.shopify\.com|shopify-section|\/cdn\/shop\/)/i.test(body) ||
    url.hostname.endsWith('.myshopify.com')
  )
    report.platform = 'Shopify'
  else if (/\/(?:wp-content|wp-includes)\//i.test(body)) report.platform = 'WordPress'
  if (!archive) report.pageId = createHmac('sha256', pageKey).update(url.href).digest('hex')
  if ((body.match(/</g)?.length ?? 0) > 38000)
    throw new InspectionError('The page is too complex for this inspection budget.')
  signal.throwIfAborted()
  stage?.('Opening an isolated offline browser')
  const browser = await chromium.launch({
    executablePath: process.env.ENSAY_CHROMIUM,
    chromiumSandbox: true,
    timeout: 10000,
    args: [
      '--host-resolver-rules=MAP * ~NOTFOUND',
      '--disable-background-networking',
      '--disable-quic',
    ],
  })
  const stop = () => void browser.close().catch(() => {})
  signal.addEventListener('abort', stop, { once: true })
  try {
    signal.throwIfAborted()
    const context = await browser.newContext({
      offline: true,
      acceptDownloads: false,
      serviceWorkers: 'block',
      permissions: [],
      reducedMotion: 'reduce',
      viewport: { width: 1280, height: 900 },
    })
    await context.route('**/*', (route) => route.abort())
    await context.routeWebSocket('**/*', (socket) => socket.close())
    const page = await context.newPage()
    const candidates = await mount(page, body)
    if (candidates.password || candidates.gate)
      throw new InspectionError(
        (archive ? 'ZIP · ' : 'HTTP 200 · ') +
          'Possible password, sign-in or access challenge. Stopped before checking styles or links. Use a public page that opens without signing in.',
      )
    report.scriptsExcluded = candidates.scripts
    report.declaredStyles = candidates.declared
    stage?.('Measuring the static page at two widths')
    let throttled = false
    report.styles = 0
    const sheets: string[] = []
    const styles = [...new Set(candidates.styles)]
      .filter((path) => {
        try {
          const u = new URL(path, url)
          return u.origin === url.origin && /\.css$/i.test(u.pathname)
        } catch {
          return false
        }
      })
      .slice(0, 2)
    for (const path of styles) {
      signal.throwIfAborted()
      const css = archive
        ? archive.style(new URL(path, url))
        : await transport.asset(url, path, 'style').catch(() => null)
      if (css && [401, 403, 429, 503].includes(css.status)) {
        report.linkStop = css.status
        throttled = true
        break
      }
      if (css?.status === 200 && css.type === 'text/css') {
        await page.evaluate((text) => {
          const style = document.createElement('style')
          style.textContent = text
          document.head.appendChild(style)
        }, css.body)
        sheets.push(css.body)
        report.styles++
      }
    }
    // Inspect only the visible static text. Never return the text to the host.
    const visibility = await page.evaluate(() => {
      const text = document.body.innerText.trim().replace(/\s+/g, ' ')
      if (
        !text ||
        getComputedStyle(document.body).display === 'none' ||
        /^(?:loading(?:[ .…!]*)|please (?:enable|turn on) javascript.*|javascript (?:is )?required.*|cargando[ .…!]*)$/i.test(
          text,
        )
      )
        return 'empty'
      return text.length < 40 ? 'sparse' : 'readable'
    })
    if (visibility === 'empty')
      throw new InspectionError(
        (archive ? 'ZIP · Export the built HTML. ' : 'HTTP 200 · ') +
          'No readable static content. This page may need JavaScript. Check it manually in your browser or use an authorized local build.',
      )
    report.limited =
      throttled ||
      (visibility === 'sparse' && candidates.scripts) ||
      styles.length !== report.styles
    report.layout = []
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 900 })
      const contentWidth = await page.evaluate(() =>
        Math.max(document.body.scrollWidth, document.documentElement.scrollWidth),
      )
      report.layout.push({ width, contentWidth, overflow: Math.max(0, contentWidth - width) })
    }
    stage?.('Running accessibility checks on the static copy')
    const { default: axe } = await import('axe-core')
    await page.evaluate(axe.source)
    const counts = await page.evaluate(async () => {
      const result = await axe.run(document, {
        resultTypes: ['violations'],
        runOnly: {
          type: 'rule',
          values: [
            'html-has-lang',
            'html-lang-valid',
            'document-title',
            'image-alt',
            'button-name',
            'link-name',
            'label',
            'heading-order',
            'page-has-heading-one',
            'duplicate-id-aria',
          ],
        },
      })
      return {
        issues: result.violations.map((v) => ({ id: v.id, nodes: v.nodes.length })),
        passed: result.passes
          .filter((rule) => !result.incomplete.some((i) => i.id === rule.id))
          .map((rule) => rule.id),
        incomplete: result.incomplete.length,
      }
    })
    const rules = axe.getRules()
    report.issues = counts.issues.map(({ id, nodes }) => {
      const rule = rules.find((r) => r.ruleId === id)
      if (!rule || !Number.isSafeInteger(nodes) || nodes < 1 || nodes > 12000) throw Error()
      return { id, nodes, help: rule.help, impact: rule.description }
    })
    report.passed = counts.passed.filter((id) => rules.some((rule) => rule.ruleId === id))
    report.incomplete = counts.incomplete
    report.evaluatedRules = new Set([...report.passed, ...report.issues.map((v) => v.id)]).size
    if (!report.evaluatedRules) report.limited = true
    if (mode === 'links') {
      report.links = []
      const paths = [...new Set(candidates.links.map((v) => pageLink(v, url)))]
        .filter((v): v is string => !!v)
        .slice(0, 4)
      for (const path of paths) {
        if (throttled) break
        signal.throwIfAborted()
        stage?.('Checking same-site link ' + (report.links.length + 1) + ' of ' + paths.length)
        const response = await transport.asset(url, path, 'link').catch(() => null)
        report.links.push({ path, status: response?.status ?? null })
        if (response && [401, 403, 429, 503].includes(response.status)) {
          report.linkStop = response.status
          break
        }
      }
    }
    signal.throwIfAborted()
    if (pace !== 'off') {
      stage?.('Running agents on offline copies')
      report.swarm = await swarm(
        context,
        pace,
        async (replica) => {
          await mount(replica, body)
          for (const css of sheets) await replica.addStyleTag({ content: css })
        },
        signal,
        team,
      )
    }
    report.requests = transport.calls
    return report
  } finally {
    signal.removeEventListener('abort', stop)
    await browser.close()
  }
}

async function mount(page: Page, body: string) {
  // Only the trusted shell and axe execute. Never navigate the browser to the URL.
  await page.setContent(
    `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-src 'none'"><title></title><body></body>`,
  )
  return page.evaluate((html) => {
    const doc = new DOMParser().parseFromString(html, 'text/html')
    const password = !!doc.querySelector(
      'input[type="password" i],input[autocomplete~="current-password" i],form[action*="/password" i]',
    )
    const gated =
      /^(?:access denied|forbidden|just a moment|attention required|verify (?:you are|you're) human|password protected|enter (?:store |your )?password|sign in to continue|iniciar sesión para continuar|acceso denegado|introduce la contraseña)\b/i
    const gate = [doc.title, doc.querySelector('h1')?.textContent ?? ''].some((v) =>
      gated.test(v.trim()),
    )
    const scripts = !!doc.querySelector(
      'script:not([type]),script[type="module"],script[type*="javascript" i]',
    )
    const declared = doc.querySelectorAll('link[rel~="stylesheet" i][href]').length
    const hasBase = !!doc.querySelector('base[href]')
    const hrefs = (selector: string) =>
      hasBase
        ? []
        : Array.from(doc.querySelectorAll(selector))
            .slice(0, 100)
            .map((el) => el.getAttribute('href') || '')
            .filter((v) => v.length > 0 && v.length <= 200)
    const links = hrefs('a[href]:not([download])')
    const styles = hrefs('link[rel~="stylesheet"][href]')
    const tags = doc.querySelectorAll('*')
    if (tags.length > 12000) throw Error()
    const lang = doc.documentElement.getAttribute('lang')
    if (lang !== null) document.documentElement.setAttribute('lang', lang)
    document.title = doc.title
    // Remove executable, nested and navigable content before importing any nodes.
    for (const el of doc.querySelectorAll(
      'script,noscript,base,meta,link,template,iframe,frame,frameset,object,embed,svg,math,portal,audio,video,source',
    ))
      el.remove()
    for (const el of doc.querySelectorAll('*')) {
      for (const attr of [...el.attributes]) {
        const n = attr.name.toLowerCase()
        if (n === 'href' && el.localName === 'a') el.setAttribute('href', '#')
        else if (
          n.startsWith('on') ||
          [
            'src',
            'srcset',
            'srcdoc',
            'action',
            'formaction',
            'ping',
            'href',
            'is',
            'autofocus',
            'background',
            'poster',
            'nonce',
          ].includes(n)
        )
          el.removeAttribute(attr.name)
      }
    }
    for (const style of doc.head.querySelectorAll('style'))
      document.head.appendChild(document.importNode(style, true))
    document.body.replaceWith(document.importNode(doc.body, true))
    return { links, styles, password, gate, scripts, declared }
  }, body)
}
