import { Updates } from './Updates.tsx'
import { AISettings, Explain } from './Intelligence.tsx'
import { securityScenario } from '../../packages/protocol/security.ts'
import { createRoot } from 'react-dom/client'
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import {
  Activity,
  Cpu,
  ShieldCheck,
  ArrowRight,
  ArrowUpRight,
  Boxes,
  Box,
  Check,
  ChevronDown,
  ChevronsUpDown,
  CircleHelp,
  Clock,
  Command,
  Download,
  FlaskConical,
  GitCompareArrows,
  History,
  House,
  ListFilter,
  Monitor,
  PanelLeft,
  Play,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  Square,
  Trash2,
  TriangleAlert,
  Workflow,
  X,
  Dna,
  Aperture,
  ScanLine,
  BookOpen,
  ExternalLink,
  Timer,
  Wrench,
  FolderPlus,
  ChevronRight,
} from 'lucide-react'
import {
  catalog,
  localScenario,
  type Flow,
  checkout,
  statuses,
  type Project,
  type Run,
  type Scenario,
  type State,
} from '../../packages/protocol/index.ts'
import '@fontsource-variable/inter'
import '@fontsource/ibm-plex-mono/latin-400.css'
import './style.css'
import {
  Modal,
  api,
  Empty,
  StatusPill,
  short,
  nameOf,
  ago,
  timestamp,
  seconds,
  device,
  proof,
} from './common.tsx'
import Terrain from './Terrain.tsx'
import { Team } from './Swarm.tsx'
import Website, { Report } from './Website.tsx'
import { reviewCount, useDestination } from './destination.ts'
import './v2.css'
import { Stats, Latency, Stream } from './Charts.tsx'
import Inspect from './Inspect.tsx'
const Security = lazy(() => import('./Security.tsx'))
const Recovery = lazy(() => import('./Recovery.tsx'))
const EvidenceMap = lazy(() => import('./EvidenceMap.tsx'))
const ModelHub = lazy(() => import('./ModelHub.tsx'))
const Local = lazy(() => import('./Local.tsx'))
const Connect = lazy(() => import('./Local.tsx').then((m) => ({ default: m.Connect })))
const Capsule = lazy(() => import('./Capsule.tsx').then((m) => ({ default: m.Capsule })))
const Studio = lazy(() => import('./Studio.tsx'))
const Compare = lazy(() => import('./Compare.tsx'))
const views = {
  'Mission Control': House,
  'Run history': History,
  'Scenario Studio': Workflow,
  Findings: TriangleAlert,
  'Time Machine': Aperture,
  'Failure DNA': Dna,
  'Compare runs': GitCompareArrows,
  'Proof Capsules': Boxes,
  'Evidence map': Workflow,
  'Security lab': ShieldCheck,
  'Resilience lab': FlaskConical,
  'Model Hub': Cpu,
}
type Page = keyof typeof views
const pages = Object.keys(views) as Page[]
const home = pages[0]
type Dialog =
  | 'destination'
  | 'connect'
  | 'settings'
  | 'project'
  | 'new'
  | 'projects'
  | 'lab'
  | 'help'
  | 'command'
  | 'delete'
  | 'remove'
  | 'fix'
function usePref(key: string, fallback = '') {
  const [v, set] = useState(() => localStorage.getItem('ensay:' + key) ?? fallback)
  return [
    v,
    (value: string) => {
      localStorage.setItem('ensay:' + key, value)
      set(value)
    },
  ] as const
}
function App() {
  const [state, update] = useState<State>()
  const [online, setOnline] = useState(false)
  const [error, setError] = useState('')
  const [receipt, announce] = useState('')
  useEffect(() => {
    const handle = (e: Event) => {
      const text = (e as CustomEvent).detail
      if (typeof text === 'string') announce(text.slice(0, 160))
    }
    window.addEventListener('ensay-export', handle)
    return () => window.removeEventListener('ensay-export', handle)
  }, [])
  const [page, setPage] = useState<Page>(home)
  const [dialog, show] = useState<Dialog>()
  const [proj, setProject] = usePref('project')
  const selected = state?.projects.find((p) => p.id === proj) ?? state?.projects[0]
  const connection = useDestination(selected?.id ?? '', !!selected?.target)
  const { target, change } = connection
  const inLab = target.kind === 'local' || target.kind === 'demo'
  const [viewReport, setReport] = useState<number>()
  const [theme, setTheme] = usePref('theme', 'Dark')
  const [motion, setMotion] = usePref('motion', 'Full')
  const [density, setDensity] = usePref('density', 'Comfortable')
  const [reader, setReader] = usePref('reader', 'Guided')
  const [sidebar, collapse] = usePref('collapsed')
  const [menu, setMenu] = useState(false)
  const [runId, choose] = useState('')
  const [event, seek] = useState<number>()
  const [query, search] = useState('')
  const [filter, select] = useState('')
  const [audience, setAudience] = useState<'solo' | 'auto' | 'eco'>('solo')
  const [scenario, configure] = useState(checkout)
  const [engine, mode] = useState<Run['engine']>('journey')
  const [busy, setBusy] = useState(false)
  const [name, rename] = useState('')
  const [now, tick] = useState(Date.now())
  const seq = useRef(0)
  const load = useCallback(async () => {
    const n = ++seq.current
    try {
      const data = await api<State>('state')
      if (n === seq.current) {
        update(data)
        setOnline(true)
      }
    } catch {
      if (n === seq.current) setOnline(false)
    }
  }, [])
  useEffect(() => {
    void load()
    const source =
      location.hostname === 'ensay.invalid' ? undefined : new EventSource('/api/events')
    const checkpoints = new Map<string, number>()
    const message = (value: string) => {
      if (!/^run:[a-f0-9-]{36}$/.test(value)) return void load()
      const generation = seq.current
      const step = (checkpoints.get(value) ?? 0) + 1
      checkpoints.set(value, step)
      void api<Run>('runs/' + value.slice(4))
        .then((fresh) => {
          if (generation !== seq.current || step !== checkpoints.get(value)) return
          update(
            (prev) =>
              prev && {
                ...prev,
                runs: prev.runs.map((r) =>
                  r.id === fresh.id && r.status === 'running' ? fresh : r,
                ),
              },
          )
        })
        .catch(() => void load())
    }
    const localMessage = (e: Event) => {
      const text = (e as CustomEvent).detail
      if (typeof text === 'string') message(text)
    }
    if (source) {
      source.onmessage = (e) => message(e.data)
      source.onerror = () => setOnline(false)
    } else window.addEventListener('ensay-state', localMessage)
    const timer = setInterval(() => {
      tick(Date.now())
      if (source && source.readyState !== 1) void load()
    }, 12000)
    return () => {
      clearInterval(timer)
      window.removeEventListener('ensay-state', localMessage)
      source?.close()
    }
  }, [load])
  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        show((s) => (s === 'command' ? undefined : 'command'))
        search('')
      } else if (e.key === 'Escape') setMenu(false)
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  }, [])
  useEffect(() => {
    document.title = page + ' — ensay.'
    window.scrollTo(0, 0)
  }, [page, proj])
  async function act(work: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await work()
      await load()
      show(undefined)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete action')
    } finally {
      setBusy(false)
    }
  }
  function modal(d?: Dialog) {
    setMenu(false)
    search('')
    setError('')
    rename('')
    show(d)
  }
  function go(p: Page, r?: Run, i?: number) {
    setReport(undefined)
    setPage(p)
    choose(r?.id ?? '')
    seek(i)
    modal()
    select('')
  }
  function switchTo(p: Project) {
    setAudience('solo')
    setProject(p.id)
    go(home)
  }
  function inspect(r: Run, i?: number) {
    go('Time Machine', r, i)
  }
  function startDialog() {
    if (!inLab) {
      go(home)
      connection.run()
      window.scrollTo(0, 0)
      return
    }
    mode('journey')
    configure(checkout)
    modal('new')
  }
  function activate(kind: 'demo' | 'local') {
    change({ kind, url: '', file: undefined, report: undefined, remember: false, mode: 'page' })
  }
  function openLab() {
    if (!project.target && !target.url && target.kind !== 'archive') activate('demo')
    modal(project.target ? 'connect' : 'lab')
  }
  if (!state)
    return (
      <div className="loading">
        <img src="/logo.svg" alt="ensay" width="40" />
        <p>Opening your workspace…</p>
        <button className="btn" onClick={load}>
          Retry connection
        </button>
      </div>
    )
  const project = selected!
  const title = project.name === 'Orbit Store' ? 'My workspace' : project.name
  const inspections = target.history
  const previousReport = inspections.find((r) => r.created === viewReport)
  const count = target.report ? reviewCount(target.report) : 0
  function connect() {
    modal(!project.target && (runs.length || project.scenarios.length) ? 'project' : 'connect')
  }
  const runs = state.runs.filter((r) => r.projectId === project.id)
  const active = state.runs.find((r) => r.status === 'running')
  const latest = runs[0]
  const run = runs.find((r) => r.id === runId) ?? latest
  const teamId = run?.environment?.team?.id
  const teammates = teamId ? runs.filter((r) => r.environment?.team?.id === teamId) : []
  const findings = runs.flatMap((r) => r.findings.map((f) => ({ r, f })))
  async function patch(body: Partial<Project>) {
    await api('projects/' + project.id, 'PATCH', body)
    await load()
  }
  function startLocal(flow: Flow, source?: Run, team?: 'auto' | 'eco') {
    activate('local')
    void act(async () => {
      const result = await api<Run>('runs', 'POST', {
        projectId: project.id,
        scenario: localScenario(flow),
        engine: 'local',
        flow,
        expectedTarget: project.target,
        team,
        replay: source?.id,
      })
      await load()
      inspect(result)
    })
  }
  function start(s: Scenario, kind: Run['engine'] = 'journey', original?: Run, fix = false) {
    if (original?.flow) {
      if (JSON.stringify(project.target) !== JSON.stringify(original.target)) {
        setError('The revision or capture policy changed. Start a new run with the saved scenario.')
        return
      }
      return startLocal(original.flow, original)
    }
    activate('demo')
    void act(async () => {
      if (fix) await patch({ fixed: true })
      const r = await api<Run>('runs', 'POST', {
        projectId: project.id,
        scenario: s,
        engine: kind,
        replay: original?.id,
      })
      await load()
      inspect(r)
    })
  }
  const cancel = () =>
    void api('cancel', 'POST', {})
      .then(load)
      .catch((err: Error) => setError(err.message))
  const isHome = page === home
  const menuActions = [
    ...pages.map((p) => ({ title: p, action: () => go(p) })),
    { title: 'New run', action: startDialog },
    { title: 'Create project', action: () => modal('project') },
    { title: 'Settings', action: () => modal('settings') },
    { title: project.target ? 'Edit connection' : 'Demo lab', action: openLab },
    { title: 'Connect local app', action: connect },
  ]
  const navigation = (p: Page) => {
    const Icon = views[p]
    return (
      <button
        key={p}
        title={p}
        aria-current={page === p ? 'page' : undefined}
        onClick={() => go(p)}
      >
        <Icon />
        <span>{p}</span>
        {p === 'Findings' && findings.length + count > 0 && <b>{findings.length + count}</b>}
      </button>
    )
  }
  const match = (r: Run) =>
    (r.status === filter || !filter) &&
    [r.id, nameOf(r), r.scenario.profile].join(' ').toLowerCase().includes(query.toLowerCase())
  function table(items: Run[], exportMode = false) {
    return items.length ? (
      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              <th>Scenario</th>
              <th>Run ID</th>
              <th>Status</th>
              <th>Duration</th>
              <th>{exportMode ? 'Frames' : 'Findings'}</th>
              <th>Started</th>
              <th>
                <span className="sr">Action</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((r) => {
              const Icon = device(r)
              return (
                <tr key={r.id} onClick={() => inspect(r)}>
                  <td>
                    <button className="plain row">
                      <Icon size={16} />
                      {nameOf(r)}
                    </button>
                  </td>
                  <td>
                    <code>{short(r.id)}</code>
                  </td>
                  <td>
                    <StatusPill status={r.status} />
                  </td>
                  <td>{seconds(r.duration)}</td>
                  <td>{exportMode ? r.events.filter((e) => e.shot).length : r.findings.length}</td>
                  <td title={new Date(r.started).toLocaleString()}>{timestamp(r.started)}</td>
                  <td>
                    {exportMode && r.status !== 'running' ? (
                      <a
                        className="btn"
                        onClick={(e) => e.stopPropagation()}
                        href={proof(r)}
                        download
                      >
                        <Download />
                        Export
                      </a>
                    ) : (
                      <ChevronRight size={15} />
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    ) : (
      <Empty>No matching runs.</Empty>
    )
  }
  const hasLabLink = ['127.0.0.1', 'localhost'].includes(location.hostname)
  const settings = [
    ['Evidence view', reader, setReader, ['Guided', 'Expert']],
    ['Theme', theme, setTheme, ['Dark', 'Light', 'OLED']],
    ['Density', density, setDensity, ['Comfortable', 'Compact']],
    ['Motion', motion, setMotion, ['Full', 'Reduced']],
  ] as const
  const noRuns = (
    <Empty>
      <h2 className="minor">No recorded runs yet</h2>
      <p>Run a scenario to collect browser evidence in this project.</p>
      <button className="btn primary" onClick={startDialog}>
        <Play />
        New run
      </button>
    </Empty>
  )
  return (
    <div
      className={
        'app v2 ' +
        theme +
        ' ' +
        motion +
        ' ' +
        density +
        (sidebar ? ' collapsed' : '') +
        (menu ? ' expanded' : '')
      }
    >
      {menu && <button aria-label="Close menu" className="scrim" onClick={() => setMenu(false)} />}
      <aside>
        <button className="brand plain" aria-label="ensay home" onClick={() => go(home)}>
          <img src="/logo.svg" alt="" />
          <span>
            ensay<i>.</i>
          </span>
        </button>
        <button
          className="project"
          title="Switch or create project"
          aria-label={title + ' · Switch project or create project'}
          onClick={() => modal('projects')}
        >
          <span className="cube">
            <Box />
          </span>
          <span>
            {title} <small>Switch project</small>
          </span>
          <ChevronsUpDown />
        </button>
        <nav>
          <div className="navcap">Workspace</div>
          {pages.slice(0, 4).map(navigation)}
          <div className="navcap">Analysis</div>
          {pages.slice(4).map(navigation)}
        </nav>
        <div className="foot">
          <button title="Help" onClick={() => modal('help')}>
            <CircleHelp />
            <span>Quick guide</span>
          </button>
          <button title="Settings" onClick={() => modal('settings')}>
            <Settings2 />
            <span>Settings</span>
          </button>
        </div>
        <div className="version">
          <span className="dot" />
          <span>{online ? 'On device' : 'Reconnecting'}</span>
          <small>V2 preview</small>
        </div>
      </aside>
      <div className="body">
        <header>
          <button
            className="icon"
            aria-label="Toggle sidebar"
            onClick={() => {
              if (innerWidth < 851) setMenu(!menu)
              else collapse(sidebar ? '' : 'yes')
            }}
          >
            <PanelLeft />
          </button>
          <i />
          <span className="crumb">{title}</span>
          <span className="slash">/</span>
          <span>{page}</span>
          <button
            className="command end"
            aria-label="Search K · Command palette"
            onClick={() => modal('command')}
          >
            <Search />
            <span>Search</span>
            <kbd aria-hidden="true">
              <Command /> K
            </kbd>
          </button>
          <i />
          <button
            className="lablink"
            title={'Current target · ' + connection.label}
            onClick={() => modal('destination')}
          >
            <span className={'dot ' + (online ? '' : 'off')} />
            <span>{online ? connection.label : 'Offline'}</span>
            <ChevronDown />
          </button>
        </header>
        <main>
          {!online && (
            <div className="notice danger">
              Connection lost. Showing the last local snapshot.{' '}
              <button className="btn" onClick={load}>
                Reconnect
              </button>
            </div>
          )}
          {receipt && (
            <div className="notice export-receipt" role="status">
              <span>{receipt}</span>
              <button
                className="icon end"
                aria-label="Dismiss export notice"
                onClick={() => announce('')}
              >
                <X />
              </button>
            </div>
          )}
          {error && !dialog && (
            <div className="notice danger" role="alert">
              {error}
              <button className="icon end" onClick={() => setError('')}>
                <X />
              </button>
            </div>
          )}
          {active && !(page === 'Time Machine' && run?.id === active.id) && (
            <div className="notice">
              <Activity />
              Running {nameOf(active)}{' '}
              <button
                className="textbtn"
                onClick={() => {
                  setProject(active.projectId)
                  inspect(active)
                }}
              >
                Watch live
              </button>
              <button className="btn end" onClick={cancel}>
                <Square />
                Stop
              </button>
            </div>
          )}
          {page === 'Time Machine' && teammates.length > 0 && (
            <section className="box app-team" aria-label="App swarm">
              <div className="row between wrap">
                <h2 className="minor">App swarm</h2>
                <span>
                  {teammates.length} of 3 sessions retained · {run.environment!.team!.slots}{' '}
                  simultaneous slots
                </span>
              </div>
              <div className="crew">
                {teammates.map((r) => (
                  <button
                    key={r.id}
                    className="btn"
                    aria-pressed={r.id === run.id}
                    onClick={() => inspect(r)}
                  >
                    {r.scenario.profile}
                    <small>
                      {!r.events.length && r.status === 'running' ? 'Queued' : r.status} ·{' '}
                      {r.events.filter((e) => e.kind === 'check').length} checks
                    </small>
                  </button>
                ))}
              </div>
              <small>
                Select a session for its evidence. Stop cancels the whole team. Re-run repeats only
                the selected profile.
              </small>
            </section>
          )}
          {page !== 'Scenario Studio' && (
            <div className="pagehead">
              <h1>{page}</h1>
              <div className="row wrap">
                {isHome && (
                  <button className="btn" onClick={openLab}>
                    <FlaskConical />
                    {project.target ? 'Edit connection' : 'Demo lab'}
                  </button>
                )}
                {['Time Machine', 'Failure DNA', 'Evidence map'].includes(page) && run && (
                  <select
                    aria-label="Selected run"
                    value={run.id}
                    onChange={(e) => {
                      choose(e.target.value)
                      seek(undefined)
                    }}
                  >
                    {runs.map((r) => (
                      <option key={r.id} value={r.id}>
                        {short(r.id)} · {nameOf(r)}
                      </option>
                    ))}
                  </select>
                )}
                {!['Time Machine', 'Model Hub', 'Resilience lab', 'Security lab'].includes(
                  page,
                ) && (
                  <button
                    className={isHome && !latest ? 'btn' : 'btn primary'}
                    onClick={startDialog}
                    disabled={!!active || !online}
                  >
                    <Play fill="currentColor" />
                    New run
                  </button>
                )}
              </div>
            </div>
          )}
          {(page === 'Run history' || page === 'Findings') && inspections.length > 0 && (
            <section className="box inspection-history">
              <div className="pad">
                <h2 className="minor">Website &amp; ZIP inspections</h2>
                <p>
                  Last five reports in this workspace session. Save a report to keep it after
                  closing.
                </p>
                {inspections.map((r, i) => (
                  <button
                    key={r.inspectionId ?? r.created}
                    className="record"
                    aria-expanded={previousReport === r}
                    onClick={() => setReport(r === previousReport ? undefined : r.created)}
                  >
                    <ScanLine size={16} />
                    <strong>{r.theme ? 'Theme ZIP' : r.source ? 'Static ZIP' : r.domain}</strong>
                    <span>{reviewCount(r)} to review</span>
                    <small className="end">
                      {new Date(r.created).toLocaleTimeString()} · {i === 0 ? 'Latest' : r.mode}
                    </small>
                    <ChevronDown size={15} />
                  </button>
                ))}
              </div>
              {previousReport?.swarm && (
                <Team live={previousReport.swarm} pending={false} pace="auto" />
              )}
              {previousReport && (
                <Report
                  key={previousReport.created}
                  report={{ ...previousReport, inspectionId: undefined }}
                />
              )}
            </section>
          )}
          <Suspense fallback={<Empty>Loading tools…</Empty>}>
            {page === 'Proof Capsules' && <Capsule />}
            {page === 'Security lab' ? (
              project.target ? (
                <Empty>
                  <h2>Choose a demo project</h2>
                  <p>
                    These checks use a disposable fixture. Connected applications cannot be
                    targeted.
                  </p>
                  <button className="btn" onClick={() => modal('project')}>
                    Create project
                  </button>
                </Empty>
              ) : (
                <Security
                  runs={runs}
                  busy={busy || !!active || !online}
                  start={(securityRevision) =>
                    void act(async () => {
                      await api('runs', 'POST', {
                        projectId: project.id,
                        engine: 'security',
                        scenario: securityScenario,
                        securityRevision,
                      })
                    })
                  }
                  inspect={inspect}
                  open={go}
                />
              )
            ) : page === 'Resilience lab' ? (
              <Recovery busy={!!active || !online} />
            ) : page === 'Evidence map' ? (
              run ? (
                <EvidenceMap key={run.id} run={run} runs={runs} inspect={(i) => inspect(run, i)} />
              ) : (
                <Empty>Run a scenario to explore its evidence.</Empty>
              )
            ) : page === 'Model Hub' ? (
              <ModelHub />
            ) : isHome ? (
              <div className="stack">
                <Website
                  key={project.id}
                  connection={connection}
                  busy={busy || !!active || !online}
                  local={connect}
                  demo={project.target ? undefined : () => start(checkout)}
                />
                {inLab && (latest || project.target) && (
                  <section className="hero box">
                    <Terrain />
                    <div className="herotext">
                      {latest ? (
                        <>
                          <div className="row kicker">
                            {latest.target ? 'Revision ' + latest.target.revision : 'Latest run'}{' '}
                            <b>/</b> <code>{short(latest.id)}</code>
                          </div>
                          <div className="row heroName">
                            <h2>{nameOf(latest)}</h2>
                            <StatusPill status={latest.status} />
                          </div>
                          <div className="row meta">
                            {latest.securityRevision ? (
                              <>
                                <ShieldCheck />
                                {latest.securityRevision}
                                <i />
                              </>
                            ) : latest.engine !== 'load' ? (
                              <>
                                <Monitor />
                                {latest.scenario.profile}
                                <i />
                              </>
                            ) : (
                              <>
                                <Activity />
                                Load
                                <i />
                              </>
                            )}
                            <Timer />
                            {seconds(latest.duration)}
                            <i />
                            <Clock />
                            {ago(latest.started)}
                            <i />
                            <TriangleAlert />
                            {latest.findings.length} finding
                            {latest.findings.length !== 1 ? 's' : ''}
                          </div>
                          <div className="row heroBtns">
                            <button className="btn" onClick={() => inspect(latest)}>
                              {latest.status === 'running' ? 'Watch live' : 'View results'}
                              <ArrowUpRight />
                            </button>
                            <button
                              className="btn quiet"
                              disabled={!!active}
                              onClick={() => start(latest.scenario, latest.engine, latest)}
                            >
                              <RotateCcw />
                              Re-run
                            </button>
                          </div>
                        </>
                      ) : (
                        <>
                          {project.flow && project.target ? (
                            <>
                              <div className="row kicker">
                                Local app · :{project.target.port} / {project.target.revision}
                              </div>
                              <h2>{project.flow.name}</h2>
                              <p>
                                {project.flow.nodes.length} nodes · {project.flow.profile} ·{' '}
                                {project.target.screenshots
                                  ? 'Masked screenshots'
                                  : 'Snapshots disabled'}
                              </p>
                              <button className="btn primary" onClick={() => go('Scenario Studio')}>
                                <Workflow />
                                Edit scenario
                              </button>
                            </>
                          ) : null}
                        </>
                      )}
                    </div>
                  </section>
                )}
                {!inLab ? null : latest ? (
                  <>
                    {latest.target && (
                      <div className="box localStatus">
                        <div className="row">
                          <ShieldCheck />
                          <div>
                            <strong>
                              {latest.status === 'passed'
                                ? 'Selected flow passed'
                                : latest.status === 'failed'
                                  ? 'Review required'
                                  : 'No final verdict'}
                            </strong>
                            <p>
                              {
                                latest.events.filter(
                                  (e) => e.node && e.kind === 'check' && e.outcome === 'ok',
                                ).length
                              }{' '}
                              successful checks ·{' '}
                              {latest.events.filter((e) => e.kind === 'action').length} actions ·{' '}
                              {latest.samples.length} responses
                            </p>
                          </div>
                        </div>
                        <button className="btn" onClick={() => go('Scenario Studio')}>
                          <Workflow />
                          Edit scenario
                        </button>
                        {runs.length > 1 && (
                          <button className="btn" onClick={() => go('Compare runs', latest)}>
                            <GitCompareArrows />
                            Compare
                          </button>
                        )}
                      </div>
                    )}
                    <Stats runs={runs} />
                    <div className="overview">
                      <Latency key={latest.id} run={latest} seek={(i) => inspect(latest, i)} />
                      <Stream run={latest} seek={(i) => inspect(latest, i)} />
                    </div>
                    <section className="box">
                      <div className="boxhead row between">
                        <h3 className="row">
                          <History />
                          Recent runs
                        </h3>
                        <button className="textbtn" onClick={() => go('Run history')}>
                          View all <ArrowRight size={14} />
                        </button>
                      </div>
                      {table(runs.slice(0, 5))}
                    </section>
                  </>
                ) : project.target ? (
                  <div className="box pad">
                    <h3>Start with a test ID</h3>
                    <p>
                      Choose a path in Scenario Studio, then add a condition that checks what should
                      appear. The saved template fits the task fixture. Screenshots require explicit
                      consent.
                    </p>
                  </div>
                ) : (
                  <div className="box pad">
                    <h3>Orbit demo selected</h3>
                    <p>
                      Select New run to choose a test scenario. Paste your URL above to switch back
                      to your website.
                    </p>
                  </div>
                )}
              </div>
            ) : page === 'Scenario Studio' && project.target ? (
              <Local
                key={project.id}
                project={project}
                onSave={(flow) => patch({ flow })}
                connect={connect}
                onRun={(flow, team) => startLocal(flow, undefined, team)}
                busy={busy || !!active}
              />
            ) : page === 'Scenario Studio' ? (
              <Studio
                key={project.id}
                project={project}
                scenario={checkout}
                onRun={(s) => start(s)}
                onSave={(s) =>
                  patch({
                    scenarios: [s, ...project.scenarios.filter((item) => item.name !== s.name)],
                  })
                }
              />
            ) : !run ? (
              inspections.length && (page === 'Run history' || page === 'Findings') ? null : (
                noRuns
              )
            ) : page === 'Run history' || page === 'Proof Capsules' ? (
              <section className="box">
                {page === 'Proof Capsules' && (
                  <div className="pad">
                    <h2 className="minor">Portable evidence · .proof</h2>
                    <p>
                      Includes the scenario, recorded events and any enabled screenshots. Check
                      names before sharing. Verify locally with{' '}
                      <code>npm run cli -- verify run.proof</code>.
                    </p>
                  </div>
                )}
                <div className="row boxhead wrap">
                  <input
                    type="search"
                    aria-label="Search runs"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                    placeholder="Search scenario or ID"
                  />
                  <ListFilter size={16} />
                  <select
                    aria-label="Status"
                    value={filter}
                    onChange={(e) => select(e.target.value)}
                  >
                    <option value="">All statuses</option>
                    {statuses.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </div>
                {table(runs.filter(match), page === 'Proof Capsules')}
              </section>
            ) : page === 'Findings' ? (
              <div className="stack">
                {findings.length === 0 ? (
                  <Empty>No findings in retained runs.</Empty>
                ) : (
                  findings.map(({ f, r }, i) => (
                    <section className="box pad" key={i}>
                      <div className="row wrap">
                        <span className="pill failed">{f.severity}</span>
                        <h2 className="minor">{f.title}</h2>
                        <code className="end">
                          {short(r.id)} · {timestamp(r.started)}
                        </code>
                      </div>
                      <p>
                        {nameOf(r)} · {f.engine} · {f.detail}
                      </p>
                      <div className="row wrap">
                        <Explain
                          target={{ kind: 'run', run: r.id, index: r.findings.indexOf(f) }}
                          jump={() => inspect(r, f.event)}
                        />
                        <button className="btn" onClick={() => inspect(r, f.event)}>
                          <ScanLine />
                          Inspect evidence
                        </button>
                        <button className="btn" onClick={() => go('Failure DNA', r)}>
                          <Dna />
                          Failure DNA
                        </button>
                      </div>
                    </section>
                  ))
                )}
              </div>
            ) : page === 'Compare runs' ? (
              <Compare key={run.id} run={run} runs={runs} inspect={inspect} />
            ) : (
              <Inspect
                key={page + run.id}
                run={run}
                previous={runs[runs.indexOf(run) + 1]}
                expertDefault={reader === 'Expert'}
                now={now}
                initial={event}
                dna={page === 'Failure DNA'}
                inspect={(i) => inspect(run, i)}
                busy={busy || !!active}
                cancel={cancel}
                replay={() => start(run.scenario, run.engine, run)}
                compare={() => go('Compare runs', run)}
                review={() => modal('fix')}
                remove={() => modal('delete')}
                graph={() => go('Failure DNA', run)}
              />
            )}
          </Suspense>
        </main>
      </div>
      {dialog && (
        <Modal
          title={
            {
              destination: 'Choose what to test',
              connect: 'Connect local app',
              settings: 'Settings',
              new: 'New run',
              lab: 'Demo lab',
              project: 'Create project',
              projects: 'Projects',
              help: 'Quick guide',
              delete: 'Delete run?',
              command: 'Command palette',
              fix: 'Review demo fix',
              remove: 'Delete project?',
            }[dialog]
          }
          onClose={() => modal()}
        >
          {error && (
            <div role="alert" className="danger">
              {error}
            </div>
          )}
          {dialog === 'connect' && (
            <Suspense fallback={<Empty>Loading connection…</Empty>}>
              <Connect
                project={project}
                onConnected={(p) => {
                  activate('local')
                  update(
                    (prev) =>
                      prev && {
                        ...prev,
                        projects: prev.projects.map((v) => (v.id === p.id ? p : v)),
                      },
                  )
                  go('Scenario Studio')
                  void load()
                }}
              />
            </Suspense>
          )}
          {dialog === 'command' && (
            <>
              <input
                autoFocus
                type="search"
                placeholder="Search commands and runs"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              <div className="choices">
                {menuActions
                  .filter((m) => m.title.toLowerCase().includes(query.toLowerCase()))
                  .map((m) => (
                    <button key={m.title} onClick={m.action}>
                      {m.title}
                      <ArrowRight />
                    </button>
                  ))}
                {runs.filter(match).map((r) => (
                  <button key={r.id} onClick={() => inspect(r)}>
                    {nameOf(r)} <code>{short(r.id)}</code>
                  </button>
                ))}
              </div>
            </>
          )}
          {dialog === 'destination' && (
            <>
              <p>
                New run follows the selected target in this project. Current selection ·{' '}
                <strong>{connection.label}</strong>
              </p>
              <div className="choices">
                <button
                  onClick={() => {
                    if (target.kind !== 'web')
                      change({
                        kind: 'web',
                        url: '',
                        report: undefined,
                        file: undefined,
                        mode: 'page',
                      })
                    go(home)
                    requestAnimationFrame(() =>
                      document.querySelector<HTMLInputElement>('.cx-start input')?.focus(),
                    )
                  }}
                >
                  <ScanLine />
                  Public website · Read only
                </button>
                <button
                  onClick={() => {
                    if (target.kind !== 'archive')
                      change({
                        kind: 'archive',
                        file: undefined,
                        report: undefined,
                        url: '',
                        remember: false,
                        mode: 'page',
                      })
                    go(home)
                  }}
                >
                  <Boxes />
                  ZIP · Static app or theme
                </button>
                {project.target ? (
                  <button
                    onClick={() => {
                      activate('local')
                      go('Scenario Studio')
                    }}
                  >
                    <Workflow />
                    Connected app · {project.target.revision}
                  </button>
                ) : (
                  <>
                    <button
                      disabled={busy || !!active}
                      onClick={() => {
                        activate('demo')
                        modal('new')
                      }}
                    >
                      <FlaskConical />
                      Orbit demo · Choose a scenario
                    </button>
                    <button onClick={connect}>
                      <Workflow />
                      Developer app · Authorized build
                    </button>
                  </>
                )}
              </div>
              <p>
                Website and ZIP reports stay in this session. You can save them to a file before
                closing.
              </p>
            </>
          )}
          {dialog === 'projects' && (
            <>
              <div className="choices">
                {state.projects.map((p) => (
                  <button key={p.id} onClick={() => switchTo(p)}>
                    <Box />
                    {p.name === 'Orbit Store' ? 'My workspace' : p.name}
                    {p === project && <Check className="end" />}
                  </button>
                ))}
              </div>
              <button className="btn primary" onClick={() => modal('project')}>
                <FolderPlus />
                Create project
              </button>
            </>
          )}
          {dialog === 'project' && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void act(async () => switchTo(await api<Project>('projects', 'POST', { name })))
              }}
            >
              <label>
                Project name
                <input
                  autoFocus
                  required
                  maxLength={48}
                  placeholder="My first experiment"
                  value={name}
                  onChange={(e) => rename(e.target.value)}
                />
              </label>
              <p>
                Give each site or app its own project. Choose a website, ZIP, demo or developer
                connection after creating it.
              </p>
              <button className="btn primary" disabled={!name.trim() || busy}>
                <Plus />
                Create project
              </button>
            </form>
          )}
          {dialog === 'new' && project.flow && project.target && (
            <>
              <h3>{project.flow.name}</h3>
              <div className="notice">
                127.0.0.1:{project.target.port} · {project.target.revision}
              </div>
              <p>
                {project.flow.profile} · {project.flow.nodes.length} nodes ·{' '}
                {project.target.scope ?? 'interact'} · GET bridge ·{' '}
                {project.target.screenshots ? 'Screenshots enabled' : 'Screenshots disabled'}
              </p>
              <label>
                Test audience
                <select
                  value={audience}
                  onChange={(e) => setAudience(e.target.value as typeof audience)}
                >
                  <option value="solo">Selected profile</option>
                  <option value="auto">3 profiles · Auto</option>
                  <option value="eco">3 profiles · Low power</option>
                </select>
              </label>
              {audience !== 'solo' && (
                <p>
                  Desktop, mobile and keyboard will each repeat this task with one shared GET
                  budget.
                </p>
              )}
              <button className="btn" onClick={() => go('Scenario Studio')}>
                Review scenario
              </button>
              <button
                className="btn primary"
                disabled={busy || !!active}
                onClick={() =>
                  startLocal(project.flow!, undefined, audience === 'solo' ? undefined : audience)
                }
              >
                <Play />
                Start run
              </button>
            </>
          )}
          {dialog === 'new' && !project.target && (
            <>
              <div className="notice">
                <Box />
                {project.name} ·{' '}
                {engine === 'load'
                  ? 'Local stock API'
                  : project.fixed
                    ? 'Patched demo'
                    : 'Original demo'}
              </div>
              <label>
                Engine
                <select value={engine} onChange={(e) => mode(e.target.value as Run['engine'])}>
                  <option value="journey">Browser journey</option>
                  <option value="load">Local load test</option>
                </select>
              </label>
              {engine === 'journey' ? (
                <>
                  <label>
                    Scenario
                    <select
                      value={scenario.name}
                      onChange={(e) =>
                        configure(
                          [...catalog, ...project.scenarios].find(
                            (s) => s.name === e.target.value,
                          )!,
                        )
                      }
                    >
                      {[...catalog, ...project.scenarios].map((s) => (
                        <option key={s.name}>{s.name}</option>
                      ))}
                    </select>
                  </label>
                  <div className="row">
                    <label>
                      Ghost user
                      <select
                        value={scenario.profile}
                        onChange={(e) =>
                          configure({ ...scenario, profile: e.target.value as Scenario['profile'] })
                        }
                      >
                        <option>Desktop</option>
                        <option>Mobile</option>
                        <option>Keyboard</option>
                      </select>
                    </label>
                    <label>
                      Network
                      <select
                        value={scenario.network}
                        onChange={(e) =>
                          configure({ ...scenario, network: e.target.value as Scenario['network'] })
                        }
                      >
                        <option>Online</option>
                        <option>Slow</option>
                        <option>Offline on submit</option>
                      </select>
                    </label>
                  </div>
                  <div className="muted">
                    {scenario.steps.length} steps · Seed {scenario.seed} · Accessibility{' '}
                    {scenario.accessibility ? 'enabled' : 'skipped'}
                  </div>
                </>
              ) : (
                <p>
                  Send bounded requests only to the built-in stock endpoint. Up to four virtual
                  users, no browser or checkout variant.
                </p>
              )}
              <button
                className="btn primary"
                disabled={!!active || busy}
                onClick={() => start(scenario, engine)}
              >
                <Play />
                Start run
              </button>
            </>
          )}
          {dialog === 'lab' && (
            <>
              <h3>Orbit Store · {project.fixed ? 'Patched' : 'Original'}</h3>
              <p>
                The original storefront submits an order without the required SKU. The patched
                version includes it. Only new runs use the selected version. Re-runs keep their
                original configuration.
              </p>
              {target.kind !== 'demo' && (
                <button
                  className="btn primary"
                  onClick={() => {
                    activate('demo')
                    modal('new')
                  }}
                >
                  Switch to demo scenarios
                </button>
              )}
              {hasLabLink && (
                <a
                  className="btn"
                  href={state.lab + '/?fixed=' + Number(project.fixed)}
                  rel="noreferrer"
                  target="_blank"
                >
                  Open storefront <ExternalLink />
                </a>
              )}
              <button
                className="btn"
                disabled={busy || !!active}
                onClick={() => act(() => patch({ fixed: !project.fixed }))}
              >
                <Wrench />
                {project.fixed ? 'Restore original' : 'Apply demo fix'}
              </button>
              <button className="btn primary" disabled={!!active} onClick={() => start(checkout)}>
                <Play />
                Run checkout flow
              </button>
            </>
          )}
          {dialog === 'fix' && (
            <>
              <p>
                Switch this project's demo to the patched order payload and repeat the recorded
                scenario. The original run stays available.
              </p>
              <pre>
                POST /api/orders{'\n'}
                <span className="danger">- {"{ product: 'orbit-01', quantity: count }"}</span>
                {'\n'}
                <span className="green">+ {"{ sku: 'orbit-01', quantity: count }"}</span>
              </pre>
              <button
                className="btn primary"
                disabled={!!active || busy}
                onClick={() => start(run.scenario, run.engine, undefined, true)}
              >
                <Wrench />
                Apply fix &amp; verify
              </button>
            </>
          )}
          {dialog === 'settings' && (
            <>
              <details className="ai-detail">
                <summary>AI · Local or API</summary>
                <AISettings />
              </details>
              {state.desktop && <Updates />}
              {settings.map(([label, value, set, options]) => (
                <label key={label}>
                  {label}
                  <select value={value} onChange={(e) => set(e.target.value)}>
                    {options.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                </label>
              ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  const retention = Number(new FormData(e.currentTarget).get('limit'))
                  if (
                    retention < state.retention &&
                    !confirm('Delete older runs above this limit in every project?')
                  )
                    return
                  void act(async () => {
                    await api('settings', 'PATCH', { retention })
                  })
                }}
              >
                <label>
                  Keep runs per project (5–100)
                  <input
                    name="limit"
                    type="number"
                    min="5"
                    max="100"
                    required
                    defaultValue={state.retention}
                  />
                </label>
                <button className="btn">Save retention</button>
              </form>
              <p>
                {state.resources.cores} CPU threads · {state.resources.freeMB} MB available at last
                update · {state.resources.rssMB} MB server RSS ·{' '}
                {((state.resources.storedBytes ?? 0) / 1048576).toFixed(1)} MB unique images ·{' '}
                {state.resources.lowResource ? 'Low resource' : 'Standard'}
              </p>
              <a className="textbtn" href="/licenses.txt" target="_blank" rel="noreferrer">
                Third-party notices <ExternalLink size={14} />
              </a>
              {state.projects.length > 1 && (
                <button className="btn danger" onClick={() => modal('remove')}>
                  Delete current project
                </button>
              )}
            </>
          )}
          {(dialog === 'delete' || dialog === 'remove') && (
            <>
              <p>
                Permanently remove{' '}
                {dialog === 'delete' ? 'run ' + short(run.id) : project.name + ' and all its runs'}{' '}
                and associated local evidence?
              </p>
              <button
                className="btn danger"
                disabled={busy}
                onClick={() =>
                  act(async () => {
                    await api(
                      dialog === 'delete' ? 'runs/' + run.id : 'projects/' + project.id,
                      'DELETE',
                    )
                    if (dialog === 'remove') connection.forget()
                    setProject(dialog === 'delete' ? project.id : '')
                    go(home)
                  })
                }
              >
                <Trash2 />
                Confirm deletion
              </button>
            </>
          )}
          {dialog === 'help' && (
            <>
              <h3>Run your first check</h3>
              <p>
                1. Paste the storefront address in Mission Control. Choose Page + links to check up
                to four links, then Start inspection. Skip DNS and API setup. For a built web app,
                import a ZIP containing index.html instead.
              </p>
              <p>
                2. Expand a visitor’s observation or a layout or accessibility finding. Select
                Explain with AI for optional guidance. Save the report before closing.
              </p>
              <p>
                3. After a change, New run repeats the selected website or ZIP. To test a new build,
                import its new ZIP. Only matching accessibility checks on a website can confirm a
                recheck.
              </p>
              <p>
                Advanced · Use Connect local app to exercise scripts on a disposable development
                build. Public websites and ZIPs are read-only static samples.
              </p>
              <p>
                {project.target ? (
                  'Edit the scenario to use your app’s test IDs. Run and export the result. After your change, choose Edit connection and repeat with a new revision and marker.'
                ) : (
                  <>
                    Choose Demo lab and restore the original if needed. Start Checkout flow. In Time
                    Machine, select the failed event, export the proof and re-run. Review the fix to
                    repeat the journey with the corrected order payload. Compare the two runs.
                  </>
                )}
              </p>
              <p>
                Ctrl / ⌘ K opens commands. Use arrow keys on the timeline to step through evidence.
              </p>
              <button className="btn primary" onClick={openLab}>
                <FlaskConical />
                {project.target ? 'Edit connection' : 'Demo lab'}
              </button>
              <a
                className="btn"
                target="_blank"
                rel="noreferrer"
                href="https://github.com/OmarADC145/Ensay#readme"
              >
                <BookOpen />
                Documentation <ArrowUpRight />
              </a>
            </>
          )}
        </Modal>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
