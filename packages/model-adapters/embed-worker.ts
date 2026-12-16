import { parentPort, workerData } from 'node:worker_threads'
import * as ort from 'onnxruntime-web'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { files } from './weights.ts'

ort.env.wasm.numThreads = 1
const { dir, texts } = workerData as { dir: string; texts: string[] }
const [model, words] = files.map((f) => {
  const bytes = readFileSync(join(dir, f.name))
  if (createHash('sha256').update(bytes).digest('hex') !== f.sha) throw Error('Invalid model file')
  return bytes
})
const vocab = new Map(
  words
    .toString()
    .split(/\r?\n/)
    .map((w, i) => [w, i]),
)
// BERT uncased WordPiece for the bounded English sentences in guidance.ts.
function tokenize(s: string) {
  const ids = [101]
  for (const word of s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .match(/[a-z0-9]+|[^\sa-z0-9]/g) ?? []) {
    const pieces: number[] = []
    let i = 0
    while (i < word.length) {
      let j = word.length
      while (j > i && !vocab.has((i ? '##' : '') + word.slice(i, j))) j--
      if (i === j) {
        pieces.splice(0, pieces.length, 100)
        break
      }
      pieces.push(vocab.get((i ? '##' : '') + word.slice(i, j))!)
      i = j
    }
    ids.push(...pieces)
  }
  return [...ids.slice(0, 63), 102]
}
const tokens = texts.map(tokenize)
const width = Math.max(...tokens.map((t) => t.length))
const dims = [texts.length, width]
const ids = tokens.flatMap((t) => t.concat(Array(width - t.length).fill(0)))
const tensor = (arr: number[]) => new ort.Tensor('int64', BigInt64Array.from(arr, BigInt), dims)
const session = await ort.InferenceSession.create(model)
const result = await session.run({
  input_ids: tensor(ids),
  attention_mask: tensor(ids.map((x) => Number(x !== 0))),
  token_type_ids: tensor(ids.map(() => 0)),
})
const data = result.last_hidden_state.data as Float32Array
const vectors = tokens.map((t, i) =>
  Array.from(
    { length: 384 },
    (_, k) => t.reduce((n, _, j) => n + data[(i * width + j) * 384 + k], 0) / t.length,
  ),
)
await session.release()
parentPort!.postMessage(vectors)
