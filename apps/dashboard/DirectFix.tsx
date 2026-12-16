import { useEffect, useRef, useState } from 'react'
import { Download, ShieldCheck } from 'lucide-react'
import {
  approvedLanguageCopy,
  decodeHTML,
  inspectLanguage,
  languageCheck,
  proposeLanguage,
  sourceLimit,
  type LanguageEdit,
} from '../../packages/protocol/repair.ts'
import './DirectFix.css'

export default function DirectFix() {
  const picker = useRef<HTMLInputElement>(null)
  const [source, setSource] = useState('')
  const [language, setLanguage] = useState('')
  const [diff, setDiff] = useState<LanguageEdit>()
  const [url, setUrl] = useState('')
  const [reading, read] = useState(false)
  const [notice, report] = useState('')
  const [error, warn] = useState('')

  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url)
    },
    [url],
  )
  function reset() {
    setSource('')
    setLanguage('')
    setDiff(undefined)
    setUrl('')
    report('')
    warn('')
  }

  async function open(file: File) {
    reset()
    read(true)
    try {
      if (!/\.html?$/i.test(file.name) || file.size > sourceLimit)
        throw Error('Choose an .html or .htm file up to 512 KiB.')
      const html = decodeHTML(await file.arrayBuffer())
      const result = inspectLanguage(html)
      if (result.status === 'inconclusive') {
        report(
          'No change proposed. Use one explicit HTML root, an optional HTML5 doctype and only simple quoted class, id, dir or lang attributes.',
        )
      } else if (result.status === 'passed') {
        report('Language already present. The check only verifies its presence.')
      } else {
        report('Missing language. Screen readers may choose the wrong pronunciation.')
        setSource(html)
      }
    } catch (err) {
      warn(
        err instanceof Error && !(err instanceof DOMException)
          ? err.message
          : 'Unable to read the selected file.',
      )
    } finally {
      read(false)
    }
  }
  function preview() {
    warn('')
    try {
      setDiff(proposeLanguage(source, language.trim()))
    } catch (err) {
      warn(err instanceof Error ? err.message : 'Unable to propose a change.')
    }
  }
  function approve() {
    if (!diff || url) return
    try {
      const copy = approvedLanguageCopy(source, diff)
      setUrl(URL.createObjectURL(new Blob([copy], { type: 'text/plain;charset=utf-8' })))
    } catch {
      warn('The copy could not be verified. Check the file size and opening tag.')
    }
  }
  return (
    <section className="direct-fix">
      <h3>Fix a missing page language</h3>
      <p>
        Choose a UTF-8 static HTML file you control, up to 512 KiB. It stays in this tab as text.
        Only the language attribute can be changed. Review the diff before approving a separate
        copy. This does not edit your original, a hosted theme or a repository.
      </p>
      <div className="row wrap">
        <label>
          Static HTML file
          <input
            type="file"
            ref={picker}
            accept=".html,.htm"
            disabled={reading}
            onChange={(e) => {
              const file = e.currentTarget.files?.[0]
              if (file) void open(file)
            }}
          />
        </label>
        {(source || notice || error) && (
          <button
            type="button"
            className="btn"
            onClick={() => {
              if (picker.current) picker.current.value = ''
              reset()
            }}
          >
            Discard
          </button>
        )}
      </div>
      <div role="status">
        {reading ? (
          'Reading locally…'
        ) : url ? (
          <span className="green">
            <ShieldCheck size={16} /> Verified on the copy · missing → present
          </span>
        ) : (
          notice
        )}
      </div>
      {source && (
        <>
          <code>{languageCheck}</code>
          {!url && (
            <div className="row wrap">
              <label>
                Page language
                <input
                  spellCheck={false}
                  autoComplete="off"
                  value={language}
                  placeholder="es, en-US, fr-CA"
                  maxLength={35}
                  onChange={(e) => {
                    setLanguage(e.currentTarget.value)
                    warn('')
                    setDiff(undefined)
                  }}
                />
              </label>
              <button type="button" disabled={!language.trim()} className="btn" onClick={preview}>
                Preview change
              </button>
            </div>
          )}
          {diff && (
            <>
              <pre role="group" aria-label="Opening tag diff">
                <span className="danger">− {diff.tag}</span>
                {'\n'}
                <span className="green">+ {diff.replacement}</span>
              </pre>
              {url ? (
                <>
                  <p>
                    The original file and website are unchanged. The copy includes the original page
                    code. Review it as text before use.
                  </p>
                  <a className="btn primary" href={url} download="ensay-reviewed.html.txt">
                    <Download />
                    Download reviewed copy
                  </a>
                </>
              ) : (
                <>
                  <p>
                    Confirm the language matches the page. Approval creates an in-memory copy and
                    repeats the same check.
                  </p>
                  <button type="button" className="btn primary" onClick={approve}>
                    Approve and verify copy
                  </button>
                </>
              )}
            </>
          )}
        </>
      )}
      {error && (
        <p className="danger" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
