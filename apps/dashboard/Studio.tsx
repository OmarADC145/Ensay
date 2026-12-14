import { useEffect, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  BadgeCheck,
  Check,
  CircleAlert,
  CreditCard,
  Download,
  Globe,
  GripVertical,
  LockKeyhole,
  Play,
  Plus,
  Redo2,
  RefreshCw,
  Route,
  Save,
  Send,
  ShoppingBasket,
  ShoppingCart,
  SlidersHorizontal,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react'
import {
  catalog,
  labels,
  scenarioSchema,
  steps,
  type Project,
  type Scenario,
  type Step,
} from '../../packages/protocol/index.ts'
import { editSteps, firstGap, readScenario } from './scenario-edit.ts'
import './studio.css'

const icons = {
  visit: Globe,
  add: ShoppingBasket,
  cart: ShoppingCart,
  reload: RefreshCw,
  checkout: CreditCard,
  submit: Send,
  confirm: BadgeCheck,
}
const hint = {
  visit: 'Navigate to the product page in Orbit Store.',
  add: 'Add one item from the product page.',
  cart: 'Open the cart and check the item count.',
  reload: 'Reload and check that the item count persists.',
  checkout: 'Move from a populated cart to checkout.',
  submit: 'Place a test order and check the API response.',
  confirm: 'Check that the receipt appears.',
}
type Props = {
  scenario: Scenario
  project: Project
  onSave: (s: Scenario) => Promise<void>
  onRun: (s: Scenario) => void
}

function exportScenario(scenario: Scenario) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(scenario, null, 2) + '\n'], { type: 'application/json' }),
  )
  a.download =
    (scenario.name.replace(/[^a-z0-9_-]+/gi, '-').toLowerCase() || 'scenario') + '.ensay.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

export default function Studio({ scenario, project, onSave, onRun }: Props) {
  const [draft, setDraft] = useState(scenario)
  const [selected, select] = useState(0)
  const [history, setHistory] = useState<{ past: Step[][]; future: Step[][] }>({
    past: [],
    future: [],
  })
  const [drop, setDrop] = useState<number>()
  const dragged = useRef<number | null>(null)
  const [insert, setInsert] = useState(0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [seedText, setSeedText] = useState(String(scenario.seed))
  const [proposed, setProposed] = useState('')
  const [created, setCreated] = useState<Scenario>()
  const [saved, setSaved] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const picker = useRef<HTMLDialogElement>(null)
  const naming = useRef<HTMLDialogElement>(null)
  const nodes = useRef<HTMLOListElement>(null)
  const path = draft.steps
  const current = path[selected]
  const gap = firstGap(path)
  const full = path.length === 16
  const library = [...catalog, ...project.scenarios]
  const source =
    library.find((s) => s.name === draft.name) ??
    (created?.name === draft.name ? created : undefined)
  const validSeed = /^[0-9]{1,5}$/.test(seedText)
  const dirty = !validSeed || JSON.stringify(source) !== JSON.stringify(draft)
  const preset = catalog.some((s) => s.name === draft.name)
  const editable = !preset && !!source
  const duplicate = library.some((s) => s.name.toLowerCase() === proposed.trim().toLowerCase())

  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  function load(next: Scenario) {
    if (dirty && !window.confirm('Discard your unsaved scenario changes?')) return
    setDraft(next)
    setSeedText(String(next.seed))
    select(0)
    setHistory({ past: [], future: [] })
    setSaved(false)
    setError('')
    nodes.current?.scrollTo({ top: 0 })
  }
  function update(changes: Partial<Scenario>) {
    setDraft({ ...draft, ...changes })
    setSaved(false)
    setError('')
  }
  function focusStep(i: number) {
    select(i)
    requestAnimationFrame(() => {
      const node = nodes.current?.children.item(i)
      node?.scrollIntoView({ block: 'nearest' })
      node?.querySelector<HTMLButtonElement>('.st-name')?.focus({ preventScroll: true })
    })
  }
  function edit(op: Parameters<typeof editSteps>[1]) {
    const next = editSteps(path, op)
    if (next === path) return
    setHistory({ past: [...history.past.slice(-39), path], future: [] })
    update({ steps: next })
    focusStep(op.type === 'move' ? op.to : Math.min(op.at, next.length - 1))
  }
  function restore(undo: boolean) {
    const { past, future } = history
    const next = (undo ? past : future).at(-1)
    if (!next) return
    setHistory(
      undo
        ? { past: past.slice(0, -1), future: [...future, path] }
        : { past: [...past, path], future: future.slice(0, -1) },
    )
    update({ steps: next })
    select(Math.min(selected, next.length - 1))
  }
  function add(at: number) {
    setInsert(at)
    picker.current?.showModal()
  }
  function saveCopy() {
    let choice = draft.name
    for (let n = 1; library.some((s) => s.name.toLowerCase() === choice.toLowerCase()); n++) {
      const suffix = n === 1 ? ' copy' : ' copy ' + n
      choice = draft.name.slice(0, 48 - suffix.length) + suffix
    }
    setProposed(choice)
    naming.current?.showModal()
    requestAnimationFrame(() => naming.current?.querySelector('input')?.select())
  }
  async function save(name: string) {
    const next = scenarioSchema.parse({ ...draft, name })
    setBusy(true)
    setError('')
    try {
      await onSave(next)
      setDraft(next)
      setCreated(next)
      setSaved(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save this scenario.')
    } finally {
      setBusy(false)
    }
  }
  async function importFile(chosen?: File) {
    if (!chosen) return
    setBusy(true)
    try {
      load(await readScenario(chosen))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed.')
    } finally {
      setBusy(false)
    }
  }
  function endDrag() {
    setDrop(undefined)
    dragged.current = null
  }
  return (
    <div className="studio">
      <div className="st-head">
        <h1>Scenario Studio</h1>
        <div className="st-tools">
          <input
            hidden
            ref={file}
            type="file"
            accept="application/json,.json"
            aria-label="Choose scenario file"
            onChange={(e) => {
              void importFile(e.target.files?.[0])
              e.target.value = ''
            }}
          />
          <button
            className="btn"
            disabled={busy}
            onClick={() => file.current?.click()}
            title="Import scenario JSON"
          >
            <Upload size={15} /> Import
          </button>
          <button
            className="btn"
            disabled={!validSeed}
            onClick={() => exportScenario(draft)}
            title="Export scenario JSON"
          >
            <Download size={15} /> Export
          </button>
          <button className="btn" disabled={busy || !validSeed} onClick={saveCopy}>
            <Save size={15} /> Save as
          </button>
          {editable && (
            <button
              className="btn"
              disabled={busy || !dirty || !validSeed}
              onClick={() => void save(draft.name)}
            >
              Save
            </button>
          )}
          <button
            className="btn primary"
            disabled={busy || !validSeed}
            onClick={() => onRun(draft)}
          >
            <Play size={14} fill="currentColor" /> Run scenario
          </button>
        </div>
      </div>
      {error && (
        <div className="st-error" role="alert">
          <CircleAlert size={16} />
          {error}
          <button onClick={() => setError('')} aria-label="Dismiss error">
            <X size={16} />
          </button>
        </div>
      )}
      <fieldset className="st-body" disabled={busy}>
        <section className="st-panel st-canvas" aria-label="Scenario steps">
          <div className="st-bar">
            <Route size={16} />
            <strong>Journey</strong>
            <span className="st-mono">{path.length} / 16</span>
            <div className="st-spacer" />
            <button
              className="st-icon"
              disabled={!history.past.length}
              title="Undo step edit"
              aria-label="Undo step edit"
              onClick={() => restore(true)}
            >
              <Undo2 size={16} />
            </button>
            <button
              className="st-icon"
              disabled={!history.future.length}
              title="Redo step edit"
              aria-label="Redo step edit"
              onClick={() => restore(false)}
            >
              <Redo2 size={16} />
            </button>
          </div>
          <ol ref={nodes} aria-label="Ordered steps">
            {path.map((step, i) => {
              const Icon = icons[step]
              const open = i === selected
              const problem = gap?.index === i
              return (
                <li
                  key={i}
                  className={`${open ? 'is-selected' : ''} ${drop === i ? (i < (dragged.current ?? 0) ? 'drop-top' : 'drop-bottom') : ''}`}
                  onDragOver={(e) => {
                    if (i > 0 && dragged.current !== null) {
                      e.preventDefault()
                      e.dataTransfer.dropEffect = 'move'
                      setDrop(i)
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault()
                    if (dragged.current !== null)
                      edit({ type: 'move', from: dragged.current, to: i })
                    endDrag()
                  }}
                >
                  <div
                    className="st-card"
                    draggable={i !== 0 && !busy}
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = 'move'
                      e.dataTransfer.setData('text/plain', String(i))
                      dragged.current = i
                      select(i)
                    }}
                    onDragEnd={endDrag}
                  >
                    <span className="st-grab" aria-hidden>
                      {i === 0 ? <LockKeyhole size={13} /> : <GripVertical size={16} />}
                    </span>
                    <button className="st-name" aria-pressed={open} onClick={() => select(i)}>
                      <span className="st-badge">
                        <Icon size={16} />
                      </span>
                      <span>{labels[step]}</span>
                      {problem && (
                        <CircleAlert
                          size={15}
                          className="st-warning"
                          aria-label="Check step order"
                        />
                      )}
                    </button>
                    <span className="st-mono st-index">{String(i + 1).padStart(2, '0')}</span>
                    {i > 0 && (
                      <div className="st-row-actions">
                        <button
                          className="st-icon"
                          aria-label={`Move step ${i + 1} up`}
                          title="Move up"
                          disabled={i === 1}
                          onClick={() => edit({ type: 'move', from: i, to: i - 1 })}
                        >
                          <ArrowUp size={14} />
                        </button>
                        <button
                          className="st-icon"
                          aria-label={`Move step ${i + 1} down`}
                          title="Move down"
                          disabled={i === path.length - 1}
                          onClick={() => edit({ type: 'move', from: i, to: i + 1 })}
                        >
                          <ArrowDown size={14} />
                        </button>
                        <button
                          className="st-icon st-remove"
                          aria-label={`Remove step ${i + 1}`}
                          title="Remove step"
                          onClick={() => edit({ type: 'remove', at: i })}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                  {!full && i < path.length - 1 && (
                    <button
                      className="st-between"
                      aria-label={`Insert after step ${i + 1}`}
                      title="Insert step"
                      onClick={() => add(i + 1)}
                    >
                      <Plus size={13} />
                    </button>
                  )}
                </li>
              )
            })}
            <li className="st-last">
              <button disabled={full} onClick={() => add(path.length)}>
                <Plus size={15} />
                {full ? 'Step limit reached' : 'Add step'}
              </button>
            </li>
          </ol>
        </section>
        <div className="st-right">
          <section className="st-panel">
            <div className="st-bar">
              <SlidersHorizontal size={15} />
              <strong>Configuration</strong>
              <div className="st-spacer" />
              <span role="status" className="st-status">
                {busy ? (
                  'Working…'
                ) : dirty ? (
                  'Unsaved'
                ) : saved ? (
                  <>
                    <Check size={14} /> Saved
                  </>
                ) : preset ? (
                  'Preset'
                ) : (
                  'Saved'
                )}
              </span>
            </div>
            <div className="st-fields">
              <label>
                Scenario
                <select
                  value={draft.name}
                  onChange={(e) => {
                    const next = library.find((s) => s.name === e.target.value)
                    if (next) load(next)
                  }}
                >
                  {!library.some((s) => s.name === draft.name) && <option>{draft.name}</option>}
                  <optgroup label="Presets">
                    {catalog.map((s) => (
                      <option key={s.name}>{s.name}</option>
                    ))}
                  </optgroup>
                  {!!project.scenarios.length && (
                    <optgroup label={project.name}>
                      {project.scenarios.map((s) => (
                        <option key={s.name}>{s.name}</option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </label>
              <div className="st-pair">
                <label>
                  Ghost user
                  <select
                    value={draft.profile}
                    onChange={(e) =>
                      update({ profile: scenarioSchema.shape.profile.parse(e.target.value) })
                    }
                  >
                    {scenarioSchema.shape.profile.options.map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Seed
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]{1,5}"
                    aria-invalid={!validSeed}
                    required
                    value={seedText}
                    onBlur={() => {
                      if (validSeed) setSeedText(String(draft.seed))
                    }}
                    onChange={(e) => {
                      setSeedText(e.target.value)
                      if (e.target.validity.valid) update({ seed: Number(e.target.value) })
                    }}
                  />
                </label>
              </div>
              {!validSeed && <span role="alert">Enter a seed of one to five digits.</span>}
              <label>
                Network
                <select
                  value={draft.network}
                  onChange={(e) =>
                    update({ network: scenarioSchema.shape.network.parse(e.target.value) })
                  }
                >
                  {scenarioSchema.shape.network.options.map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
              <label className="st-check">
                <input
                  type="checkbox"
                  checked={draft.accessibility}
                  onChange={(e) => update({ accessibility: e.target.checked })}
                />{' '}
                Accessibility checks
              </label>
            </div>
          </section>
          <section className="st-panel st-context">
            <span className="st-mono">STEP {String(selected + 1).padStart(2, '0')}</span>
            <strong>{labels[current]}</strong>
            <p>{hint[current]}</p>
            <button className="btn" disabled={full} onClick={() => add(selected + 1)}>
              <Plus size={15} /> Insert after
            </button>
          </section>
          {gap && (
            <button className="st-gap" onClick={() => focusStep(gap.index)}>
              <CircleAlert size={16} />
              <span>
                Check step {gap.index + 1}. {gap.message}
              </span>
            </button>
          )}
        </div>
      </fieldset>
      <dialog ref={picker} aria-labelledby="st-add">
        <div className="st-bar">
          <strong id="st-add">Add step {insert + 1}</strong>
          <div className="st-spacer" />
          <button className="st-icon" aria-label="Close" onClick={() => picker.current?.close()}>
            <X size={16} />
          </button>
        </div>
        <div className="st-choices">
          {steps.map((step) => {
            const Icon = icons[step]
            return (
              <button
                key={step}
                onClick={() => {
                  picker.current?.close()
                  edit({ type: 'insert', at: insert, step })
                }}
              >
                <Icon size={18} />
                <span>
                  <strong>{labels[step]}</strong>
                  <small>{hint[step]}</small>
                </span>
              </button>
            )
          })}
        </div>
      </dialog>
      <dialog ref={naming} aria-labelledby="st-save">
        <div className="st-bar">
          <strong id="st-save">Save to {project.name}</strong>
          <div className="st-spacer" />
          <button className="st-icon" aria-label="Close" onClick={() => naming.current?.close()}>
            <X size={16} />
          </button>
        </div>
        <form
          className="st-fields"
          onSubmit={(e) => {
            e.preventDefault()
            if (!duplicate && proposed.trim()) {
              naming.current?.close()
              void save(proposed.trim())
            }
          }}
        >
          <label>
            Scenario name
            <input
              required
              maxLength={48}
              value={proposed}
              onChange={(e) => setProposed(e.target.value)}
            />
          </label>
          {duplicate && <p role="alert">Choose a unique name in this project.</p>}
          <button className="btn primary" disabled={duplicate || !proposed.trim()} type="submit">
            Save scenario
          </button>
        </form>
      </dialog>
    </div>
  )
}
