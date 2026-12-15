import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import ts from 'typescript'
import { redact } from '../packages/evidence/index.ts'

// Narrow source checks for ENSAY itself. No project path or external source is accepted.
test('ENSAY storage passes only literal SQL to SQLite prepare and exec', async () => {
  const source = await readFile('apps/server/storage.ts', 'utf8')
  const ast = ts.createSourceFile('storage.ts', source, ts.ScriptTarget.Latest)
  let calls = 0
  function visit(node: ts.Node) {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      ['prepare', 'exec'].includes(node.expression.name.text)
    ) {
      assert.equal(node.arguments.length, 1)
      assert.ok(
        ts.isStringLiteralLike(node.arguments[0]),
        'Keep statement text constant and bind values separately',
      )
      calls++
    }
    ts.forEachChild(node, visit)
  }
  visit(ast)
  assert.ok(calls > 0)
})
test('Dashboard sources avoid HTML insertion and direct environment access. Evidence redacts API key fields', async () => {
  const files = (await readdir('apps/dashboard')).filter((path) => /\.tsx?$/.test(path))
  assert.ok(files.includes('main.tsx'))
  for (const file of files) {
    const src = await readFile('apps/dashboard/' + file, 'utf8')
    assert.equal(
      /dangerouslySetInnerHTML|\.(?:innerHTML|outerHTML)\s*=|insertAdjacentHTML|process\.env|import\.meta\.env/.test(
        src,
      ),
      false,
      file,
    )
  }
  const marker = 'ENSAY_TEST_CANARY'
  for (const key of ['apiKey', 'API_KEY', 'api-key'])
    assert.ok(!redact(JSON.stringify({ [key]: marker })).includes(marker))
})
