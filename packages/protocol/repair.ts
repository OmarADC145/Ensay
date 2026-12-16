// Parse only a small, unambiguous HTML prologue. The rest remains opaque text.
// Browsers may request subresources even when parsing a detached document.
export const sourceLimit = 512 * 1024
export const languageCheck = 'source.v1.html-has-lang'

type Root = { start: number; tag: string; lang?: string; valueAt?: number }
type Observation = { assertion: typeof languageCheck } & (
  { status: 'inconclusive' } | { status: 'passed' | 'failed'; root: Root }
)

export function decodeHTML(bytes: ArrayBuffer): string {
  if (bytes.byteLength > sourceLimit) throw Error('Choose a file up to 512 KiB.')
  try {
    // Preserve a leading byte order mark when the reviewed copy is encoded again.
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)
  } catch {
    throw Error('Choose a UTF-8 HTML file.')
  }
}

function rootTag(source: string): Root | undefined {
  const prefix = source.slice(0, 4096)
  const start =
    /^(?:\uFEFF)?[\t\n\f\r ]*(?:<!doctype[\t\n\f\r ]+html[\t\n\f\r ]*>[\t\n\f\r ]*)?/i.exec(
      prefix,
    )![0].length
  const tag = /^<html(?=[ \t\n\f\r>])[^<>]{0,256}>/i.exec(prefix.slice(start))?.[0]
  if (!tag || /<html(?=[ \t\n\f\r/>])/i.test(source.slice(start + tag.length))) return
  const root: Root = { start, tag }
  // Only literal, quoted, non-executable attributes are eligible for review.
  const attr =
    /[ \t\n\f\r]+(class|id|dir|lang)[ \t\n\f\r]*=[ \t\n\f\r]*(["'])([A-Za-z0-9 ._-]*)\2/iy
  const seen = new Set<string>()
  let pos = 5
  while (!/^[ \t\n\f\r]*>$/.test(tag.slice(pos))) {
    attr.lastIndex = pos
    const match = attr.exec(tag)
    if (!match) return
    const key = match[1].toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    pos = attr.lastIndex
    if (key === 'lang') {
      root.lang = match[3]
      root.valueAt = pos - 1 - match[3].length
    }
  }
  return root
}

export function inspectLanguage(source: string): Observation {
  const root =
    source.length <= sourceLimit &&
    !source.includes('\0') &&
    new TextEncoder().encode(source).byteLength <= sourceLimit
      ? rootTag(source)
      : undefined
  if (!root) return { assertion: languageCheck, status: 'inconclusive' }
  return { assertion: languageCheck, status: root.lang?.trim() ? 'passed' : 'failed', root }
}

export interface LanguageEdit {
  assertion: typeof languageCheck
  tag: string
  replacement: string
  language: string
}

export function proposeLanguage(source: string, language: string): LanguageEdit {
  const before = inspectLanguage(source)
  if (before.status !== 'failed')
    throw Error('A missing language on one explicit HTML root is required.')
  if (!/^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i.test(language) || language.length > 35)
    throw Error('Enter a language tag such as es, en-US or fr-CA.')
  let canonical: string
  try {
    canonical = Intl.getCanonicalLocales(language)[0]
  } catch {
    throw Error('Use a supported language tag such as en-US.')
  }
  const { tag, valueAt, lang } = before.root
  const replacement =
    valueAt === undefined
      ? tag.slice(0, 5) + ' lang="' + canonical + '"' + tag.slice(5)
      : tag.slice(0, valueAt) + canonical + tag.slice(valueAt + (lang?.length ?? 0))
  return { assertion: languageCheck, tag, replacement, language: canonical }
}

// The issuer holds the immutable original and the operator-reviewed tag pair in memory.
// Re-check both documents and reject any change outside the exact approved replacement.
export function verifyLanguage(source: string, edit: LanguageEdit, copy: string) {
  const before = inspectLanguage(source)
  const after = inspectLanguage(copy)
  if (
    before.status !== 'failed' ||
    after.status !== 'passed' ||
    edit.assertion !== before.assertion ||
    before.assertion !== after.assertion
  )
    return false
  let proposed: LanguageEdit
  try {
    proposed = proposeLanguage(source, edit.language)
  } catch {
    return false
  }
  const { start, tag } = before.root
  return (
    tag === edit.tag &&
    edit.replacement === proposed.replacement &&
    after.root.lang === edit.language &&
    after.root.start === start &&
    after.root.tag === edit.replacement &&
    source.slice(0, start) === copy.slice(0, start) &&
    source.slice(start + tag.length) === copy.slice(start + edit.replacement.length)
  )
}

export function approvedLanguageCopy(source: string, edit: LanguageEdit) {
  const before = inspectLanguage(source)
  if (before.status !== 'failed') throw Error('The original check could not be reproduced.')
  const { start, tag } = before.root
  const copy = source.slice(0, start) + edit.replacement + source.slice(start + tag.length)
  if (!verifyLanguage(source, edit, copy))
    throw Error('The reviewed edit could not be verified. No copy was saved.')
  return copy
}
