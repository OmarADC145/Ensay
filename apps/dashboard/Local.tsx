import { sameFlow } from '../../packages/protocol/compare.ts'
import { useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  ChevronRight,
  Clipboard,
  Eye,
  FileCheck2,
  GitBranch,
  Globe,
  GripVertical,
  Keyboard,
  Link2,
  MousePointer2,
  Play,
  Plus,
  RefreshCw,
  Redo2,
  Save,
  ShieldCheck,
  Trash2,
  Undo2,
} from 'lucide-react'
import {
  defaultFlow,
  assertions,
  verbs,
  scopes,
  outsideScope,
  inputs,
  sampleValues,
  type Flow,
  type Action,
  type Project,
} from '../../packages/protocol/index.ts'
import { api } from './common.tsx'
import {
  createNode,
  importFlow,
  localTarget,
  reorder,
  summary,
  validate,
  type Operation,
} from './local-edit.ts'
import './local.css'

const operations = {
  visit: ['Visit', Globe],
  choose: ['Choose link or button', GitBranch],
  route: ['Assert path', Globe],
  response: ['Assert response', FileCheck2],
  missing: ['Assert removed', Eye],
  fill: ['Fill input', Keyboard],
  click: ['Click', MousePointer2],
  reload: ['Reload', RefreshCw],
  ifVisible: ['If visible', GitBranch],
  visible: ['Assert visible', Eye],
  contains: ['Assert text', FileCheck2],
} as const
const choices = Object.keys(operations) as Operation[]
const err = (e: unknown) => (e instanceof Error ? e.message : 'Could not complete the request.')

export function Connect({
  project,
  onConnected,
}: {
  project: Project
  onConnected: (p: Project) => void
}) {
  const base = 'projects/' + project.id + '/'
  const [url, address] = useState('http://localhost:' + (project.target?.port ?? 4173))
  const [revision, version] = useState(project.target?.revision ?? 'original')
  const [scope, selectScope] = useState<keyof typeof scopes>(project.target?.scope ?? 'interact')
  const [token, receive] = useState('')
  const [consent, approve] = useState(false)
  const [screenshots, capture] = useState(false)
  const [error, report] = useState('')
  const [busy, lock] = useState(false)
  const [copied, mark] = useState(false)
  const tokenInput = useRef<HTMLInputElement>(null)
  const target = localTarget(url, revision, screenshots)
  async function generate() {
    if (busy) return
    lock(true)
    report('')
    receive('')
    mark(false)
    try {
      const response = await api<{ token: string }>(base + 'challenge', 'POST', {})
      if (!/^[a-f0-9]{64}$/.test(response.token)) throw Error('Unexpected marker format.')
      receive(response.token)
    } catch (e) {
      report(err(e))
    } finally {
      lock(false)
    }
  }
  async function connect() {
    if (!target || !token || busy || !consent) return
    lock(true)
    report('')
    try {
      onConnected(await api<Project>(base + 'connect', 'POST', { ...target, scope }))
    } catch (e) {
      report(err(e))
    } finally {
      lock(false)
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(token)
      mark(true)
    } catch {
      tokenInput.current?.select()
      report('Copy the selected marker manually.')
    }
  }
  return (
    <form
      className="lc-connect"
      onSubmit={(e) => {
        e.preventDefault()
        void connect()
      }}
    >
      <p>
        Use a trusted test build with synthetic data. Chromium can follow approved paths and
        interact with your app. Only GET requests to this port are allowed.
      </p>
      <fieldset disabled={busy}>
        <div className="lc-address">
          <label>
            Local URL
            <input
              type="url"
              required
              spellCheck={false}
              value={url}
              onChange={(e) => {
                address(e.target.value)
                approve(false)
              }}
            />
          </label>
          <label>
            Revision
            <input
              required
              maxLength={40}
              spellCheck={false}
              value={revision}
              onChange={(e) => version(e.target.value)}
            />
          </label>
        </div>
        {!target ? (
          <p className="danger">
            Use http://localhost:4173 or 127.0.0.1 with an explicit port from 1024 to 65535,
            excluding 11434. Revision accepts letters, digits, dots, underscores and hyphens.
          </p>
        ) : (
          <p>Connects to 127.0.0.1:{target.port}. Label each build with a distinct revision.</p>
        )}
        <section>
          <h3 className="row">
            <ShieldCheck />
            Verify control of the app
          </h3>
          <p>
            Serve the marker as plain text at <code>/.well-known/ensay</code> on the target. Leave
            it available for each run. Keep the file out of source control.
          </p>
          {token && (
            <>
              <div className="row">
                <input
                  aria-label="Ownership marker"
                  ref={tokenInput}
                  value={token}
                  readOnly
                  onFocus={(e) => e.target.select()}
                />
                <button type="button" className="btn" onClick={copy}>
                  {copied ? <Check /> : <Clipboard />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
              <p>Verify within 10 minutes. Generating a new marker replaces this challenge.</p>
            </>
          )}
          <button type="button" className={token ? 'textbtn' : 'btn'} onClick={generate}>
            {token ? 'Generate a new marker' : 'Generate marker'}
          </button>
        </section>
        <details>
          <summary>Try the included task app</summary>
          <p>
            In a second terminal at the project root, run this command and paste the marker when
            prompted. Use port 4173 and revision original.
          </p>
          <code>node apps/fixtures/index.ts tasks original 4173</code>
        </details>
        <label>
          Permissions
          <select
            value={scope}
            onChange={(e) => {
              selectScope(e.target.value as keyof typeof scopes)
              approve(false)
            }}
          >
            <option value="inspect">Static inspection</option>
            <option value="interact">Browser interaction</option>
            <option value="disposable">Disposable API simulation</option>
          </select>
        </label>
        <p>
          {scopes[scope]}.{' '}
          {scope === 'disposable'
            ? 'Only the reserved /__ensay/ API is simulated. Confirm this is a disposable test build.'
            : ''}
        </p>
        <label className="lc-check">
          <input
            type="checkbox"
            checked={screenshots}
            onChange={(e) => capture(e.target.checked)}
          />
          Include screenshots
        </label>
        {screenshots && (
          <p>
            Images enter local storage and exported proofs. Masking can miss private page content.
          </p>
        )}
        <label className="lc-check">
          <input
            type="checkbox"
            required
            checked={consent}
            onChange={(e) => approve(e.target.checked)}
          />
          I own or have permission to test this local app.
        </label>
      </fieldset>
      {error && (
        <p role="alert" className="danger">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={!target || !token || !consent || busy}
        className="btn primary"
      >
        <Link2 />
        Verify &amp; connect
      </button>
    </form>
  )
}

function NodeFields({
  node,
  update,
  position,
  count,
}: {
  node: Action
  update: (n: Action) => void
  position: number
  count: number
}) {
  const terminal = position === count - 1
  function changeType(op: Operation) {
    const next = createNode([], op)
    next.id = node.id
    if ('testId' in next && 'testId' in node) next.testId = node.testId
    update(next)
  }
  return (
    <div className="lc-fields">
      <label>
        Operation
        <select
          disabled={position === 0}
          value={node.op}
          onChange={(e) => changeType(e.target.value as Operation)}
        >
          {choices
            .filter((op) => !terminal || assertions.includes(op))
            .map((op) => (
              <option key={op} value={op}>
                {operations[op][0]}
              </option>
            ))}
        </select>
      </label>
      <label>
        Node ID
        <input
          spellCheck={false}
          maxLength={32}
          value={node.id}
          onChange={(e) => update({ ...node, id: e.target.value })}
        />
      </label>
      <small>Keep IDs stable between builds for comparison.</small>
      {'path' in node && (
        <label>
          Path
          <input
            spellCheck={false}
            maxLength={120}
            value={node.path}
            onChange={(e) => update({ ...node, path: e.target.value })}
          />
        </label>
      )}
      {node.op === 'choose' && (
        <label>
          Alternate test ID
          <input
            value={node.alternative}
            onChange={(e) => update({ ...node, alternative: e.target.value })}
          />
        </label>
      )}
      {node.op === 'response' && (
        <>
          <label>
            Request method
            <select
              value={node.method}
              onChange={(e) => update({ ...node, method: e.target.value as typeof node.method })}
            >
              {verbs.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Expected HTTP status
            <input
              type="number"
              min={200}
              max={299}
              value={node.status}
              onChange={(e) => update({ ...node, status: Number(e.target.value) })}
            />
          </label>
          <label>
            Required JSON key (optional)
            <input
              value={node.field ?? ''}
              onChange={(e) => update({ ...node, field: e.target.value || undefined })}
            />
          </label>
          <small>Checks an observed response. The assertion sends no requests.</small>
        </>
      )}
      {'testId' in node && (
        <>
          <label>
            Test ID
            <input
              spellCheck={false}
              maxLength={50}
              value={node.testId}
              onChange={(e) => update({ ...node, testId: e.target.value })}
            />
          </label>
          <code className="lc-preview">data-testid="{node.testId}"</code>
        </>
      )}
      {node.op === 'fill' && (
        <>
          <label>
            Synthetic input
            <select
              value={node.value}
              onChange={(e) => update({ ...node, value: e.target.value as typeof node.value })}
            >
              {inputs.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <code className="lc-preview">{sampleValues[node.value]}</code>
        </>
      )}
      {node.op === 'contains' && (
        <label>
          Expected text
          <input
            maxLength={80}
            value={node.text}
            onChange={(e) => update({ ...node, text: e.target.value })}
          />
        </label>
      )}
      {node.op === 'click' && (
        <label>
          Clicks
          <select
            value={node.repeat}
            onChange={(e) => update({ ...node, repeat: Number(e.target.value) })}
          >
            {[1, 2, 3].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      )}
      {node.op === 'ifVisible' && (
        <>
          <label>
            Steps to skip if missing
            <select
              value={node.skip}
              onChange={(e) => update({ ...node, skip: Number(e.target.value) })}
            >
              {[1, 2, 3, 4].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <small>
            If visible, continue to the next step. Otherwise jump to step {position + node.skip + 2}
            .
          </small>
        </>
      )}
      {node.op === 'reload' && (
        <small>Refresh the current page without starting a new session.</small>
      )}
      {terminal && <small>The final assertion runs on every path that reaches the end.</small>}
    </div>
  )
}

function download(flow: Flow) {
  const anchor = document.createElement('a')
  anchor.href = URL.createObjectURL(
    new Blob([JSON.stringify(flow, null, 2) + '\n'], { type: 'application/json' }),
  )
  anchor.download = 'scenario-v2.json'
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(anchor.href), 1000)
}

type Props = {
  project: Project
  onSave: (flow: Flow) => Promise<void>
  onRun: (flow: Flow, team?: 'eco' | 'auto') => void
  connect: () => void
  busy: boolean
}
type Frame = { draft: Flow; index: number }

export default function Local({ project, onSave, onRun, connect, busy }: Props) {
  const saved = project.flow ?? defaultFlow
  const [curr, edit] = useState<Frame>({ draft: saved, index: 0 })
  const [history, record] = useState<{ past: Frame[]; future: Frame[] }>({ past: [], future: [] })
  const [insert, operation] = useState<Operation>('click')
  const [waiting, lock] = useState(false)
  const [alert, report] = useState('')
  const [notice, say] = useState('')
  const [schedule, team] = useState<'solo' | 'auto' | 'eco'>('solo')
  const [over, hover] = useState<number>()
  const file = useRef<HTMLInputElement>(null)
  const drag = useRef<number | null>(null)
  const list = useRef<HTMLOListElement>(null)
  const { draft, index } = curr
  const { nodes } = draft
  const node = nodes[index]
  const target = project.target!
  const parsed = validate(draft)
  const denied = parsed.valid && outsideScope(parsed.valid, target)
  const valid = denied ? undefined : parsed.valid
  const error = denied
    ? 'The selected permissions exclude these actions. Edit the scenario or reconnect.'
    : parsed.error
  const dirty = !valid || !sameFlow(valid, saved)
  const insertAt = Math.min(index + 1, nodes.length - 1)
  const actions = nodes.reduce((sum, item) => sum + (item.op === 'click' ? item.repeat : 1), 0)
  const selected = String(index + 1).padStart(2, '0')
  function set(frame: Frame) {
    record({ past: [...history.past.slice(-39), curr], future: [] })
    edit(frame)
    report('')
    say('')
  }
  function change(part: Partial<Flow>, pos = index) {
    set({ draft: { ...draft, ...part }, index: pos })
  }
  function undo(back: boolean) {
    const { past, future } = history
    const frame = (back ? past : future).at(-1)
    if (!frame) return
    record(
      back
        ? { past: past.slice(0, -1), future: [...future, curr] }
        : { past: [...past, curr], future: future.slice(0, -1) },
    )
    edit(frame)
    say('')
    report('')
  }
  function select(pos: number) {
    edit({ ...curr, index: pos })
  }
  function focus(pos: number) {
    requestAnimationFrame(() => {
      const item = list.current?.children.item(pos)?.querySelector<HTMLButtonElement>('.lc-select')
      item?.scrollIntoView({ block: 'nearest' })
      item?.focus({ preventScroll: true })
    })
  }
  function move(from: number, to: number) {
    const next = reorder(nodes, from, to)
    if (next === nodes) return
    change({ nodes: next }, to)
    focus(to)
  }
  function add() {
    const next = nodes.slice()
    next.splice(insertAt, 0, createNode(nodes, insert))
    change({ nodes: next }, insertAt)
    focus(insertAt)
  }
  function remove(i: number) {
    const next = nodes.filter((_, j) => j !== i)
    change({ nodes: next }, i)
    focus(i)
  }
  async function read(input: File) {
    lock(true)
    report('')
    say('')
    try {
      const flow = await importFlow(input)
      set({ draft: flow, index: 0 })
      say('Imported as a draft. Review every step before running or saving.')
    } catch (e) {
      report(e instanceof SyntaxError ? 'Invalid scenario JSON.' : err(e))
    } finally {
      lock(false)
    }
  }
  async function save() {
    if (!valid) return
    report('')
    say('')
    lock(true)
    try {
      await onSave(valid)
      edit({ draft: valid, index })
      say('Scenario saved.')
    } catch (e) {
      report(err(e))
    } finally {
      lock(false)
    }
  }
  async function health() {
    report('')
    say('')
    lock(true)
    try {
      const response = await api<{ ok: boolean }>('projects/' + project.id + '/health', 'POST', {})
      if (response.ok) say('The local app returned its ownership marker.')
      else report('Could not validate the app marker. Check the connection.')
    } catch (e) {
      report(err(e))
    } finally {
      lock(false)
    }
  }
  return (
    <div className="lc-studio">
      <div className="pagehead">
        <h1>Scenario Studio</h1>
        <div className="row wrap">
          <input
            type="file"
            hidden
            ref={file}
            accept=".json,application/json"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.currentTarget.value = ''
              if (f) void read(f)
            }}
          />
          <button className="btn" disabled={waiting} onClick={() => file.current?.click()}>
            <ArrowUpFromLine />
            Import
          </button>
          <button
            className="btn"
            disabled={!valid || waiting}
            onClick={() => valid && download(valid)}
          >
            <ArrowDownToLine />
            Export
          </button>
          <button className="btn" disabled={!valid || waiting || busy || !dirty} onClick={save}>
            <Save />
            Save
          </button>
          <select
            aria-label="Test audience"
            disabled={busy || waiting}
            value={schedule}
            onChange={(e) => team(e.target.value as typeof schedule)}
          >
            <option value="solo">Selected profile</option>
            <option value="auto">3 profiles · Auto</option>
            <option value="eco">3 profiles · Low power</option>
          </select>
          <button
            className="btn primary"
            disabled={!valid || waiting || busy}
            onClick={() => valid && onRun(valid, schedule === 'solo' ? undefined : schedule)}
          >
            <Play />
            {schedule === 'solo' ? 'Run scenario' : 'Run app swarm'}
          </button>
        </div>
      </div>
      {schedule !== 'solo' && (
        <p className="notice">
          Repeat the same task on desktop, mobile and keyboard in isolated sessions.{' '}
          {schedule === 'auto' ? 'Up to three at once.' : 'One at a time.'} All three share one
          request budget. Only use a disposable build with synthetic data.
        </p>
      )}
      <div className="lc-connection box row wrap">
        <Link2 size={16} />
        <code>127.0.0.1:{target.port}</code>
        <span className="lc-revision">{target.revision}</span>
        <small>{target.scope ?? 'interact'}</small>
        <small>{target.screenshots ? 'Screenshots on' : 'Screenshots off'}</small>
        <div className="row end">
          <button className="textbtn" disabled={waiting || busy} onClick={health}>
            Check connection
          </button>
          <button className="textbtn" disabled={waiting || busy} onClick={connect}>
            Edit connection <ChevronRight size={14} />
          </button>
        </div>
      </div>
      {alert || error ? (
        <div className="lc-feedback danger" role="alert">
          {alert || error}
        </div>
      ) : notice ? (
        <div role="status" className="lc-feedback green">
          {notice}
        </div>
      ) : null}
      {dirty && (
        <p>
          Save before leaving this page. Running the draft records a new run without replacing the
          saved scenario.
        </p>
      )}
      <fieldset className="lc-grid" disabled={waiting}>
        <section className="box lc-board">
          <div className="lc-toolbar row wrap">
            <h2>Journey</h2>
            <code>
              {nodes.length}/16 nodes · {actions}/20 actions
            </code>
            <div className="row end">
              <button
                className="icon"
                title="Undo"
                aria-label="Undo"
                disabled={!history.past.length}
                onClick={() => undo(true)}
              >
                <Undo2 />
              </button>
              <button
                className="icon"
                title="Redo"
                aria-label="Redo"
                disabled={!history.future.length}
                onClick={() => undo(false)}
              >
                <Redo2 />
              </button>
            </div>
          </div>
          <ol ref={list}>
            {nodes.map((item, i) => {
              const [label, Icon] = operations[item.op]
              const edge = i === 0 || i === nodes.length - 1
              const active = index === i
              const skip = node.op === 'ifVisible' && i > index && i <= index + node.skip
              return (
                <li
                  key={i}
                  className={
                    (active ? 'lc-selected ' : '') +
                    (edge ? 'lc-edge ' : '') +
                    (over === i ? 'lc-drop ' : '') +
                    (skip ? 'lc-skip' : '')
                  }
                  onDragOver={(e) => {
                    if (edge || drag.current === null) return
                    e.preventDefault()
                    hover(i)
                  }}
                  onDrop={(e) => {
                    e.preventDefault()
                    if (!edge && drag.current !== null) move(drag.current, i)
                    drag.current = null
                    hover(undefined)
                  }}
                >
                  <code className="lc-index">{String(i + 1).padStart(2, '0')}</code>
                  <div className="lc-node">
                    {!edge && (
                      <div
                        className="lc-grip"
                        draggable
                        aria-hidden="true"
                        onDragStart={(e) => {
                          drag.current = i
                          e.dataTransfer.setData('text/plain', String(i))
                          e.dataTransfer.effectAllowed = 'move'
                        }}
                        onDragEnd={() => {
                          drag.current = null
                          hover(undefined)
                        }}
                      >
                        <GripVertical size={15} />
                      </div>
                    )}
                    <button className="lc-select" aria-pressed={active} onClick={() => select(i)}>
                      <span className={'lc-type lc-' + item.op}>
                        <Icon size={16} />
                      </span>
                      <span>
                        <strong>{label}</strong>
                        <code>{summary(item)}</code>
                      </span>
                    </button>
                    {!edge && (
                      <div className="lc-tools">
                        <button
                          className="icon tiny"
                          aria-label={'Move step ' + (i + 1) + ' up'}
                          disabled={i === 1}
                          onClick={() => move(i, i - 1)}
                        >
                          <ArrowUp />
                        </button>
                        <button
                          className="icon tiny"
                          aria-label={'Move step ' + (i + 1) + ' down'}
                          disabled={i === nodes.length - 2}
                          onClick={() => move(i, i + 1)}
                        >
                          <ArrowDown />
                        </button>
                        <button
                          className="icon tiny"
                          aria-label={'Remove step ' + (i + 1)}
                          onClick={() => remove(i)}
                        >
                          <Trash2 />
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              )
            })}
          </ol>
          <div className="lc-add row wrap">
            <select
              aria-label="New operation"
              value={insert}
              onChange={(e) => operation(e.target.value as Operation)}
            >
              {choices.map((op) => (
                <option key={op} value={op}>
                  {operations[op][0]}
                </option>
              ))}
            </select>
            <button className="btn" disabled={nodes.length >= 16} onClick={add}>
              <Plus />
              Insert after {insertAt}
            </button>
          </div>
        </section>
        <div className="lc-side">
          <section className="box">
            <div className="lc-toolbar row">
              <code>STEP {selected}</code>
              <h2>{operations[node.op][0]}</h2>
            </div>
            <NodeFields
              node={node}
              position={index}
              count={nodes.length}
              update={(n) => change({ nodes: nodes.map((item, i) => (index === i ? n : item)) })}
            />
          </section>
          <section className="box">
            <div className="lc-toolbar row between">
              <h2>Configuration</h2>
              <small>{dirty ? 'Unsaved draft' : 'Saved'}</small>
            </div>
            <div className="lc-fields">
              <label>
                Scenario name
                <input
                  maxLength={48}
                  value={draft.name}
                  onChange={(e) => change({ name: e.target.value })}
                />
              </label>
              <label>
                Ghost user
                <select
                  value={draft.profile}
                  onChange={(e) => change({ profile: e.target.value as Flow['profile'] })}
                >
                  <option>Desktop</option>
                  <option>Mobile</option>
                  <option>Keyboard</option>
                </select>
              </label>
              <label>
                Behavior
                <select
                  value={draft.persona ?? 'Standard'}
                  onChange={(e) => change({ persona: e.target.value as Flow['persona'] })}
                >
                  {['Standard', 'Beginner', 'Impatient', 'Returning'].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <small>
                {draft.persona === 'Returning'
                  ? 'Prefers the alternate visible control in Choose steps. Memory resets between sessions.'
                  : draft.persona === 'Impatient'
                    ? 'Short pauses and a 600 ms limit for ordinary element waits.'
                    : draft.persona === 'Beginner'
                      ? 'Pauses at least 400 ms between actions.'
                      : 'Seeded pauses. Choose steps prefer the first visible option.'}
              </small>
              <div className="lc-pair">
                <label>
                  Connection
                  <select
                    value={draft.network ?? 'Online'}
                    onChange={(e) => change({ network: e.target.value as Flow['network'] })}
                  >
                    <option>Online</option>
                    <option value="Slow">+240 ms</option>
                  </select>
                </label>
                <label>
                  Action limit
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={draft.actionBudget ?? 20}
                    onChange={(e) => change({ actionBudget: Number(e.target.value) })}
                  />
                </label>
              </div>
              <div className="lc-pair">
                <label>
                  Seed
                  <input
                    type="number"
                    min={0}
                    max={99999}
                    value={Number.isNaN(draft.seed) ? '' : draft.seed}
                    onChange={(e) => change({ seed: e.target.valueAsNumber })}
                  />
                </label>
                <label>
                  Patience (ms)
                  <input
                    type="number"
                    min={300}
                    max={5000}
                    value={Number.isNaN(draft.patience) ? '' : draft.patience}
                    onChange={(e) => change({ patience: e.target.valueAsNumber })}
                  />
                </label>
              </div>
              <label className="lc-check">
                <input
                  type="checkbox"
                  checked={draft.accessibility}
                  onChange={(e) => change({ accessibility: e.target.checked })}
                />
                Accessibility checks
              </label>
              <small>
                Use synthetic names and values only. A run keeps this configuration in local
                evidence.
              </small>
            </div>
          </section>
        </div>
      </fieldset>
    </div>
  )
}
