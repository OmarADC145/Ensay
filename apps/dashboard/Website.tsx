import { upload } from './upload.ts'
import { Explain } from './Intelligence.tsx'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Cable,
  Copy,
  Download,
  FileCode2,
  Globe2,
  Link2,
  LockKeyhole,
  Monitor,
  ShieldCheck,
  Smartphone,
  Square,
  X,
} from 'lucide-react'
import { api } from './common.tsx'
import { Team, Fleet } from './Swarm.tsx'
import { reviewCount, type Connection } from './destination.ts'
import { FlaskConical } from 'lucide-react'
import {
  recheck,
  type InspectionProgress,
  type DomainRecord,
  type PageReport,
  type WebsiteMode,
} from '../../packages/protocol/connect.ts'
import { NextStep, RuleAdvice } from './PageAdvice.tsx'
import './Website.css'

const Providers = lazy(() => import('./Providers.tsx'))
const DirectFix = lazy(() => import('./DirectFix.tsx'))
type Tool = 'providers' | 'dns' | 'fix'
const titles = { providers: 'Shopify & GitHub', dns: 'Verify domain', fix: 'Review a fix' }
function CopyValue({ name, value }: { name: string; value: string }) {
  const [note, notify] = useState('')
  return (
    <div className="cx-copy">
      <span>{name}</span>
      <code>{value}</code>
      <button
        className="btn"
        aria-label={'Copy ' + name}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value)
            notify('Copied')
          } catch {
            notify('Select the text to copy')
          }
        }}
      >
        <Copy />
        {note || 'Copy'}
      </button>
    </div>
  )
}
function Dns({ url }: { url: string }) {
  const [zone, setZone] = useState('')
  const [record, set] = useState<DomainRecord>()
  const [status, show] = useState('')
  const [verified, mark] = useState(false)
  const [pending, lock] = useState(false)
  async function act(command: 'challenge' | 'verify' | 'forget') {
    if (!url.trim() && command !== 'forget') {
      show('Enter the website above first.')
      return
    }
    lock(true)
    show('')
    try {
      if (command === 'challenge') {
        const challenge = await api<DomainRecord>('connect/challenge', 'POST', { url })
        set(challenge)
        setZone(challenge.host.replace(/^www\./, ''))
        mark(false)
      }
      if (command === 'forget') {
        await api('connect/forget', 'POST', {})
        set(undefined)
        mark(false)
      }
      if (command === 'verify') {
        const { verified } = await api<{ verified: boolean }>('connect/verify', 'POST', { url })
        mark(verified)
        show(
          verified
            ? 'Record matched at ' +
                new Date().toLocaleTimeString() +
                '. You can remove the TXT record.'
            : 'No matching record yet. Check the host and allow time for DNS propagation.',
        )
      }
    } catch (e) {
      show((e as Error).message)
    } finally {
      lock(false)
    }
  }
  return (
    <div className="cx-dns">
      <p>
        A TXT record only proves control of this hostname. Skip this to inspect a public page. To
        sign in to Shopify Admin, use Shopify &amp; GitHub with a Shopify token. A GoDaddy record
        cannot sign you in.
      </p>
      {record && (
        <>
          <p>
            Open DNS records at your provider. Add a TXT record, paste the name and value below,
            keep the default TTL and save. ENSAY never edits DNS.
          </p>
          <label>
            Domain managed in GoDaddy or Cloudflare
            <input
              aria-label="DNS zone"
              value={zone}
              onChange={(e) => setZone(e.target.value.trim().toLowerCase())}
            />
          </label>
          {zone.includes('.') && record.name.endsWith('.' + zone) ? (
            <CopyValue
              name="Host when the provider appends your domain"
              value={record.name.slice(0, -1 - zone.length)}
            />
          ) : (
            <p>
              Enter the domain as shown in your DNS panel. It must match the end of the record name.
            </p>
          )}
          <CopyValue key={record.name} name="Record name" value={record.name} />
          <CopyValue key={record.value} name="TXT value" value={record.value} />
          <p>
            If the provider appends the zone, enter only the part before it. For example, use{' '}
            <code>_ensay.www</code> for www.example.com in the example.com zone. Check before{' '}
            {new Date(record.expires).toLocaleTimeString()}.
          </p>
          <div className="row wrap">
            {[
              ['GoDaddy', 'https://www.godaddy.com/help/add-a-txt-record-19232'],
              [
                'Cloudflare',
                'https://developers.cloudflare.com/dns/manage-dns-records/how-to/create-dns-records/',
              ],
              [
                'Shopify',
                'https://help.shopify.com/en/manual/domains/managing-domains/edit-dns-settings',
              ],
            ].map(([label, href]) => (
              <a key={label} href={href} target="_blank" rel="noreferrer">
                {label} instructions ↗
              </a>
            ))}
          </div>
        </>
      )}
      <div className="row wrap">
        {!record ? (
          <button className="btn" disabled={pending} onClick={() => void act('challenge')}>
            Create TXT instructions
          </button>
        ) : (
          <>
            {!verified && (
              <button className="btn primary" disabled={pending} onClick={() => void act('verify')}>
                Check TXT record
              </button>
            )}
            <button className="btn" disabled={pending} onClick={() => void act('forget')}>
              Forget record
            </button>
          </>
        )}
      </div>
      <span role="status">{pending ? 'Checking…' : status}</span>
    </div>
  )
}
function Progress({ id, show }: { id: string; show: (value: InspectionProgress) => void }) {
  const [step, update] = useState<InspectionProgress>()
  useEffect(() => {
    const ctrl = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    async function poll() {
      try {
        const value = await api<InspectionProgress>('connect/progress', 'POST', { id }, ctrl.signal)
        if (!ctrl.signal.aborted) {
          update(value)
          show(value)
        }
      } catch {
        /* The inspection may finish before its status request. */
      }
      if (!ctrl.signal.aborted) timer = setTimeout(poll, 225)
    }
    timer = setTimeout(poll, 120)
    return () => {
      clearTimeout(timer)
      ctrl.abort()
    }
  }, [id, show])
  return (
    <div className="cx-progress row wrap">
      <span role="status">{step?.stage ?? 'Starting inspection…'}</span>
      {step && <code>{Math.floor(step.elapsedMs / 1000)} s elapsed · 30 s budget</code>}
    </div>
  )
}
export function Report({ report: r, fix }: { report: PageReport; fix?: () => void }) {
  const issues = r.issues?.length ?? 0
  const count = reviewCount(r)
  return (
    <section className="cx-results" aria-label="Inspection report">
      <div className="row between wrap">
        <div>
          <div className="kicker">
            {r.theme
              ? 'Theme ZIP · Contents only'
              : r.source
                ? 'Local ZIP · Static index.html'
                : r.domain + ' · HTTP ' + r.status}
            {r.platform ? ' · ' + r.platform + ' signals' : ''}
          </div>
          <h2 aria-live="polite">
            {r.theme
              ? 'Shopify theme inventory'
              : r.json
                ? 'Valid JSON response'
                : count
                  ? count + ' item' + (count === 1 ? '' : 's') + ' to review'
                  : r.limited ||
                      r.incomplete ||
                      r.swarm?.agents.some((a) => a.state === 'inconclusive') ||
                      r.links?.some((l) => !l.status || l.status >= 300)
                    ? 'Some checks need manual review'
                    : 'No findings in this static sample'}
          </h2>
        </div>
        <a
          className="btn"
          href={
            'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(r, null, 2))
          }
          download="ensay-inspection.json"
        >
          <Download />
          Save report
        </a>
      </div>
      {r.theme ? (
        <section className="theme-review">
          <div role="note" className="cx-advice" aria-label="Next step">
            <strong>To test the storefront, choose Use URL and paste its public address.</strong>
            <p>
              Liquid runs on Shopify. ENSAY only checked the ZIP directory for common files. No
              rendering, sign-in, network requests or agent tests took place.
            </p>
          </div>
          <p>
            {r.theme.files} nonempty entries · {r.theme.sections} section files · Missing defaults
            may be intentional. Review them with the theme author.
          </p>
          {r.theme.entries.map((entry) => (
            <div className="row between wrap" key={entry.path}>
              <code>
                {entry.path}
                {entry.path.startsWith('templates/') ? ' (.json or .liquid)' : ''}
              </code>
              <span>{entry.present ? 'Listed' : 'Missing or empty'}</span>
            </div>
          ))}
        </section>
      ) : (
        <>
          {!r.json && <NextStep report={r} />}
          {r.source ? (
            <p>
              No network requests. Only static HTML and up to two local stylesheets were inspected.
            </p>
          ) : (
            <>
              <dl className="cx-stats">
                {[
                  ['First headers', r.headersMs + ' ms'],
                  ['Document', r.durationMs + ' ms'],
                  ['Response', (r.bytes / 1024).toFixed(1) + ' KiB'],
                  ['Request attempts', r.requests],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              <p>
                Measured at {new Date(r.created).toLocaleTimeString()} · {r.redirects}{' '}
                {r.redirects === 1 ? 'redirect' : 'redirects'}. Both times include DNS and TLS for
                the final response. Rendering is excluded.
              </p>
            </>
          )}
          {r.json ? (
            <p>
              Top-level {r.json.shape} · {r.json.entries} entries. Response values are discarded.
              This checks syntax only.
            </p>
          ) : (
            <>
              {r.comparison && (
                <section aria-label="Rechecked rules" className="cx-links">
                  <h3>Previous accessibility findings</h3>
                  {r.comparison.rules.map(({ id, outcome }) => (
                    <div className="row between" key={id}>
                      <code>{id}</code>
                      <span className={outcome === 'Passed on recheck' ? 'green' : ''}>
                        {outcome}
                      </span>
                    </div>
                  ))}
                  <p>
                    {r.comparison.comparable
                      ? 'Only an explicit pass on the same page counts. This cannot establish which change caused the result.'
                      : 'The page, coverage or inspection conditions no longer match. The earlier checks remain unconfirmed.'}
                  </p>
                </section>
              )}
              <div className="cx-grid">
                <div>
                  <h3>Layout</h3>
                  {r.layout?.map(({ width, contentWidth, overflow }, index) => (
                    <details className="cx-width" key={width}>
                      <summary>
                        <span className="row wrap">
                          {width < 500 ? <Smartphone size={16} /> : <Monitor size={16} />}
                          <code>{width} px</code>
                          <span className={overflow ? 'danger' : 'green'}>
                            {overflow ? overflow + ' px overflow' : 'Fits width'}
                          </span>
                        </span>
                        <span className="cx-track" title={'Content width ' + contentWidth + ' px'}>
                          <span
                            style={{ width: Math.min(100, (width / contentWidth) * 100) + '%' }}
                          />
                        </span>
                      </summary>
                      <p>
                        {contentWidth} px of content in a {width} px viewport.{' '}
                        {overflow
                          ? 'Check rigid widths and text wrapping. Omitted styles can affect this measurement.'
                          : 'No horizontal overflow measured. Check for clipped content separately.'}
                      </p>
                      {overflow > 0 && r.inspectionId && (
                        <Explain
                          target={{ kind: 'page', report: r.inspectionId, group: 'layout', index }}
                        />
                      )}
                    </details>
                  ))}
                  <p>Select a width to inspect the measurement.</p>
                </div>
                <div>
                  <h3>Accessibility</h3>
                  {!issues && <p>No violations observed in this subset.</p>}
                  {r.issues?.map((v, index) => (
                    <details key={v.id}>
                      <summary>
                        {v.help} · {v.nodes}
                      </summary>
                      <RuleAdvice issue={v} />
                      {r.inspectionId && (
                        <Explain
                          target={{ kind: 'page', report: r.inspectionId, group: 'issues', index }}
                        />
                      )}
                      {fix && v.id === 'html-has-lang' && (
                        <button className="btn" onClick={fix}>
                          Review a local copy
                        </button>
                      )}
                    </details>
                  ))}
                  <p>
                    {r.evaluatedRules} of 10 rules returned a pass or finding at 1280 px ·{' '}
                    {r.incomplete} inconclusive. Other rules may not apply. Manual review is still
                    needed.
                  </p>
                </div>
              </div>
              {r.links && (
                <div className="cx-links">
                  <h3>Same-site links</h3>
                  {r.linkStop && (
                    <p role="status">
                      Stopped sampling after HTTP {r.linkStop}. Respect the site’s access limits.
                    </p>
                  )}
                  {!r.links.length && <p>No eligible links were checked.</p>}
                  {r.links.map((l, index) => (
                    <div className="row between" key={l.path}>
                      <code>{l.path}</code>
                      <span className={l.status === 404 || l.status === 410 ? 'danger' : ''}>
                        {l.status ?? '—'} ·{' '}
                        {l.status === 404 || l.status === 410
                          ? 'Broken'
                          : l.status && l.status >= 200 && l.status < 300
                            ? 'Responded'
                            : 'Unconfirmed'}
                      </span>
                      {(l.status === 404 || l.status === 410) && r.inspectionId && (
                        <Explain
                          target={{ kind: 'page', report: r.inspectionId, group: 'links', index }}
                        />
                      )}
                    </div>
                  ))}
                  <p>HEAD requests only. Redirects and unsupported responses remain unconfirmed.</p>
                </div>
              )}
              <p>
                Static HTML · {r.styles} of {r.declaredStyles} linked stylesheets included. Scripts,
                external assets and images were blocked.{' '}
                {!r.source && 'Recheck compares previous accessibility findings only.'} Save your
                report before closing the app.
              </p>
            </>
          )}
        </>
      )}
    </section>
  )
}
export default function Website({
  busy,
  local,
  demo,
  connection,
}: {
  busy: boolean
  local: () => void
  demo?: () => void
  connection: Connection
}) {
  const { target, change, request, consume } = connection
  const { url, mode, pace, report } = target
  const archive = target.kind === 'archive'
  const [live, show] = useState<InspectionProgress>()
  const first = !report

  const cleanAddress = url.split(/[?#]/, 1)[0]
  const needsCleaning = cleanAddress !== url

  const [tool, open] = useState<Tool>()
  const [message, notify] = useState('')
  const [pending, lock] = useState(false)

  const ref = useRef<{ id: string; controller: AbortController } | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const extra = useRef<HTMLDivElement>(null)
  useEffect(
    () => () => {
      const job = ref.current
      if (job) {
        job.controller.abort()
        void api('connect/stop', 'POST', { id: job.id }).catch(() => {})
      }
    },
    [],
  )
  function edit(v: string) {
    if (
      /^(?:_ensay(?:\.|$)|ensay-verification=|shp(?:at|ca|pa|ss)_|github_pat_|gh[pousr]_)/i.test(
        v.trim(),
      ) ||
      v.includes('@')
    ) {
      change({ kind: 'web', url: '', file: undefined, report: undefined, remember: false })
      notify(
        'Paste only the public storefront address here. TXT records go in DNS. API tokens belong in Shopify & GitHub.',
      )
      input.current?.focus()
      return
    }
    change({ kind: 'web', url: v, file: undefined, report: undefined, remember: false })
    notify('')
  }
  useEffect(() => {
    if (!request) return
    consume()
    if (pending || busy) return
    if (archive && !target.file) {
      notify('Select your ZIP again. Files stay private to each session.')
      return
    }
    if (!archive && needsCleaning) {
      input.current?.focus()
      return
    }
    void run(archive ? target.file : undefined)
  }, [request])
  function panel(next?: Tool) {
    open(next)
    if (next) requestAnimationFrame(() => extra.current?.scrollIntoView({ block: 'nearest' }))
  }
  const zip = useRef<HTMLInputElement>(null)
  async function run(file?: File) {
    if (ref.current || busy || (!file && needsCleaning)) return
    const selection = file
      ? { kind: 'archive' as const, file, url: '', mode: 'page' as const, remember: false }
      : { kind: 'web' as const, file: undefined, url, mode }
    change({ ...selection, report: file && file !== target.file ? undefined : report })
    show(undefined)
    if (file && file.size > 5242880) {
      notify('Select a ZIP up to 5 MiB.')
      return
    }
    if (!file && !url.trim()) {
      notify('Enter the public website address.')
      input.current?.focus()
      return
    }
    const job = { id: crypto.randomUUID(), controller: new AbortController() }
    ref.current = job
    lock(true)
    notify('')
    open(undefined)
    try {
      const data = file
        ? await upload('/api/connect/archive', {
            method: 'POST',
            headers: {
              'X-Ensay': '1',
              'Content-Type': 'application/zip',
              'X-Inspection-Id': job.id,
              'X-Ensay-Pace': pace,
            },
            body: file,
            signal: AbortSignal.any([job.controller.signal, AbortSignal.timeout(35000)]),
          }).then(async (r) => {
            const d = await r.json()
            if (!r.ok) throw Error(d.error || 'Could not import ZIP.')
            return d as PageReport
          })
        : await api<PageReport>(
            'connect/inspect',
            'POST',
            { id: job.id, url, mode, pace: mode === 'json' ? 'off' : pace },
            job.controller.signal,
          )
      if (!job.controller.signal.aborted) {
        const result =
          !file && report && !report.source && !report.limited ? recheck(report, data) : data
        change({ ...selection, report: result, history: [result, ...target.history].slice(0, 5) })
      }
    } catch (e) {
      notify(job.controller.signal.aborted ? 'Inspection stopped.' : (e as Error).message)
    } finally {
      lock(false)
      ref.current = null
    }
  }
  function stop(event: React.MouseEvent) {
    event.preventDefault()
    const job = ref.current
    if (!job) return
    job.controller.abort()
    void api('connect/stop', 'POST', { id: job.id }).catch(() => {})
  }
  return (
    <section className="box cx" aria-label="ENSAY Connect">
      <div className={'cx-head' + (first ? ' cx-first' : '')}>
        {first && <Fleet />}
        <div className="kicker row">
          <Globe2 size={16} /> ENSAY Connect
        </div>
        <h2>
          {first
            ? 'What should we test?'
            : archive
              ? report?.theme
                ? 'Theme review'
                : 'Static site review'
              : report?.domain}
        </h2>
        <p>
          {archive
            ? 'Selected ZIP · ' + (target.file?.name ?? 'Choose a file to continue')
            : first
              ? 'Paste a website or import a static app. Get evidence and next steps in one run.'
              : 'New run repeats this inspection. Change the address to test another site.'}
        </p>
        <form
          className="cx-start"
          onSubmit={(e) => {
            e.preventDefault()
            if (archive && !target.file) {
              zip.current?.click()
              return
            }
            void run(archive ? target.file : undefined)
          }}
        >
          {archive ? (
            <div className="file-target">
              <FileCode2 />
              <strong>{target.file?.name || 'Select a ZIP'}</strong>
              <button type="button" className="btn" disabled={pending} onClick={() => edit('')}>
                Use URL
              </button>
            </div>
          ) : (
            <>
              <label>
                Website URL
                <input
                  ref={input}
                  value={url}
                  type="text"
                  inputMode="url"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={1024}
                  disabled={pending}
                  onChange={(e) => edit(e.target.value)}
                  placeholder="https://your-store.com"
                />
              </label>
              <label>
                Inspection mode
                <select
                  value={mode}
                  disabled={pending}
                  onChange={(e) => {
                    change({ kind: 'web', mode: e.target.value as WebsiteMode, report: undefined })
                    notify('')
                  }}
                >
                  <option value="page">Page review</option>
                  <option value="links">Page + links</option>
                  <option value="json">Public JSON</option>
                </select>
              </label>
            </>
          )}
          {pending ? (
            <button key="stop" type="button" className="btn danger" onClick={stop}>
              <Square />
              Stop
            </button>
          ) : (
            <button
              key="start"
              className="btn primary"
              type="submit"
              disabled={busy || needsCleaning}
            >
              {archive
                ? target.file
                  ? 'Run ZIP again'
                  : 'Choose ZIP'
                : report && !report.source
                  ? report.json || !report.issues?.length || report.limited
                    ? 'Run again'
                    : 'Recheck'
                  : 'Start inspection'}{' '}
              <ArrowRight />
            </button>
          )}
        </form>
        {needsCleaning && (
          <div className="row wrap" role="status">
            <p>Remove query parameters and fragments before sharing this address.</p>
            <button
              className="btn"
              onClick={() => {
                edit(cleanAddress)
                input.current?.focus()
              }}
            >
              Use clean URL
            </button>
          </div>
        )}
        <div className="cx-note">
          <LockKeyhole size={14} />
          <span aria-live="polite">
            {archive
              ? 'Static HTML or theme inventory only. No scripts or network requests.'
              : mode === 'json'
                ? 'Read a public JSON response and measure timing. Check syntax and shape only. No credentials or stored values.'
                : 'Read the HTML and up to two same-site stylesheets for layout, accessibility and timing.' +
                  (mode === 'links' ? ' Check up to four same-site links with HEAD.' : '') +
                  ' No scripts, sign-in or checkout.'}
          </span>
        </div>
        <div className="cx-options row wrap">
          <input
            ref={zip}
            hidden
            aria-label="Static ZIP"
            type="file"
            accept=".zip,application/zip"
            onChange={(e) => {
              const file = e.currentTarget.files?.[0]
              e.currentTarget.value = ''
              if (file) void run(file)
            }}
          />
          <button
            type="button"
            className="btn"
            disabled={busy || pending}
            onClick={() => zip.current?.click()}
          >
            <FileCode2 size={16} />
            Import ZIP
          </button>
          {demo && (
            <button className="btn" disabled={busy || pending} onClick={demo}>
              <FlaskConical size={16} /> Try demo
            </button>
          )}
          {url && !archive && /^((https:\/\/)?[a-z0-9.-]+)\/?$/i.test(url) && (
            <label className="remember">
              <input
                type="checkbox"
                checked={target.remember}
                disabled={pending}
                onChange={(e) => change({ remember: e.target.checked })}
              />
              Remember domain after inspection
            </label>
          )}
          {!url && <small>Static site or theme inventory · ZIP up to 5 MiB</small>}
        </div>
        {pending && ref.current && <Progress id={ref.current.id} show={show} />}
        {message && (
          <p className="danger" role="alert">
            {message}
          </p>
        )}
      </div>
      {!report?.theme && (archive || mode !== 'json') && (
        <Team
          pace={pace}
          pending={pending}
          live={pending ? live?.swarm : report?.swarm}
          report={!pending && !report?.limited ? report?.inspectionId : undefined}
          setPace={(pace) => change({ pace, report: undefined })}
        />
      )}
      {report && !pending && message && <p role="status">Showing the previous completed report.</p>}
      {report && !pending && <Report report={report} fix={() => panel('fix')} />}
      <div className="cx-tools">
        {(
          [
            ['providers', Link2],
            ['dns', ShieldCheck],
            ['fix', FileCode2],
          ] as const
        ).map(([key, Icon]) => (
          <button
            className="textbtn"
            key={key}
            aria-expanded={tool === key}
            disabled={pending}
            onClick={() => panel(tool === key ? undefined : key)}
          >
            <Icon size={15} />
            {titles[key]}
          </button>
        ))}
        <button
          className="textbtn"
          title="Advanced · Authorize a local development server"
          disabled={pending}
          onClick={local}
        >
          <Cable size={15} />
          Connect local app
        </button>
        {report && !pending && (
          <button
            className="textbtn end"
            onClick={() => {
              change({
                kind: 'web',
                url: '',
                report: undefined,
                file: undefined,
                history: [],
                remember: false,
              })
              notify('')
              open(undefined)
              input.current?.focus()
            }}
          >
            Clear inspection
          </button>
        )}
      </div>
      {tool && (
        <div className="cx-extra" ref={extra}>
          <div className="row between">
            <h2>{titles[tool]}</h2>
            <button className="icon" aria-label="Close connection options" onClick={() => panel()}>
              <X />
            </button>
          </div>
          <Suspense fallback={<p>Opening…</p>}>
            {tool === 'dns' ? (
              <Dns key={cleanAddress} url={cleanAddress} />
            ) : tool === 'fix' ? (
              <DirectFix />
            ) : (
              <Providers
                onSite={(v) => {
                  change({
                    kind: 'web',
                    url: v,
                    mode: 'page',
                    file: undefined,
                    report: undefined,
                    remember: false,
                  })
                  notify('')
                  open(undefined)
                  input.current?.focus()
                }}
              />
            )}
          </Suspense>
        </div>
      )}
    </section>
  )
}
