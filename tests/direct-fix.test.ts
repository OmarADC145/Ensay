import test from 'node:test'
import assert from 'node:assert/strict'
import {
  approvedLanguageCopy,
  decodeHTML,
  inspectLanguage,
  languageCheck,
  proposeLanguage,
  sourceLimit,
  verifyLanguage,
} from '../packages/protocol/repair.ts'

test('local review preserves the original bytes outside the approved tag and repeats the exact assertion', () => {
  const bytes = new TextEncoder().encode(
      '\ufeff<!DOCTYPE html>\r\n<HTML class="store" dir=\'ltr\'><body>🍋 limón</body></HTML>',
    ),
    source = decodeHTML(bytes.buffer)
  const edit = proposeLanguage(source, 'es-mx')
  assert.equal(edit.tag, `<HTML class="store" dir='ltr'>`)
  assert.equal(edit.replacement, `<HTML lang="es-MX" class="store" dir='ltr'>`)
  assert.equal(edit.assertion, languageCheck)
  const copy = approvedLanguageCopy(source, edit)
  assert.equal(inspectLanguage(source).status, 'failed')
  assert.equal(inspectLanguage(copy).status, 'passed')
  assert.deepEqual(new TextEncoder().encode(copy.replace(' lang="es-MX"', '')), bytes)
  assert.equal(verifyLanguage(source, edit, copy), true)
  assert.equal(verifyLanguage(source, edit, copy + ' '), false)
  assert.equal(verifyLanguage(source, edit, copy.replace('es-MX', 'fr')), false)
  assert.equal(verifyLanguage(source, edit, source), false)
  assert.equal(verifyLanguage(source, edit, copy.slice(copy.indexOf('<body>'))), false)
  assert.equal(verifyLanguage(copy, edit, copy), false)
  assert.throws(() => approvedLanguageCopy(source, { ...edit, replacement: '<html lang="fr">' }))
  assert.throws(() =>
    approvedLanguageCopy(source, { ...edit, assertion: 'unrelated' } as unknown as typeof edit),
  )
})
test('replaces only a missing or blank literal and never parses the remainder as markup', () => {
  const source = `<html\nLANG = '   ' id="root"><body><script>throw Error()</script></body></html>`
  assert.equal(
    approvedLanguageCopy(source, proposeLanguage(source, 'en')),
    source.replace("'   '", "'en'"),
  )
  assert.throws(() => proposeLanguage('<html lang="en">', 'it'))
  for (const hint of ['', '123', 'en-US"', 'en/US', '{{ locale }}', 'en-US-GB', 'de\n']) {
    assert.throws(() => proposeLanguage(source, hint), hint)
  }
})
test('fails closed on unknown templates, duplicate roots, ambiguous tags, encoding and size violations', () => {
  for (const source of [
    '<body>missing root',
    '<html><html lang="de">',
    '<html><HTML>',
    '<html lang="" Lang="en">',
    '<html lang=de>',
    '<html lang="{{ locale }}">',
    '<html id="a" id="b">',
    '<html><body>\0',
    '<html😌>',
    '<html hidden>',
    '<html class="x>">',
    '<html dir="rtl"',
    '<!doctype html><script></script><html>',
    '<html>' + 'a'.repeat(sourceLimit),
  ]) {
    assert.equal(inspectLanguage(source).status, 'inconclusive')
    assert.throws(() => proposeLanguage(source, 'fr'))
  }
  assert.throws(() => decodeHTML(Uint8Array.of(255).buffer))
  assert.throws(() => decodeHTML(new ArrayBuffer(sourceLimit + 1)))
  const full = '<html>'.padEnd(sourceLimit, 'a')
  assert.throws(() => approvedLanguageCopy(full, proposeLanguage(full, 'fr')))
})
