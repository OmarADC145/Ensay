import { createHash } from 'node:crypto'
import { createReadStream, existsSync } from 'node:fs'
import { mkdir, open, rename, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'

const origin =
  'https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/751bff37182d3f1213fa05d7196b954e230abad9/'
export const files = [
  {
    name: 'model.onnx',
    url: origin + 'onnx/model_quantized.onnx',
    size: 22972370,
    sha: 'afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1',
  },
  {
    name: 'vocab.txt',
    url: origin + 'vocab.txt',
    size: 231508,
    sha: '07eced375cec144d27c900241f3e339478dec958f92fddbc551f295c992038a3',
  },
]
export const total = files.reduce((n, f) => n + f.size, 0)
export function included(dir?: string) {
  return !!dir && files.every((f) => existsSync(join(dir, f.name)))
}
export async function prepared(dir: string) {
  for (const f of files)
    if ((await stat(join(dir, f.name)).catch(() => null))?.size !== f.size) return false
  return true
}
async function download(url: string, signal: AbortSignal) {
  for (let i = 0; i < 5; i++) {
    const dest = new URL(url)
    if (
      dest.protocol !== 'https:' ||
      dest.username ||
      dest.password ||
      dest.port ||
      !['huggingface.co', 'hf.co'].some(
        (d) => dest.hostname === d || dest.hostname.endsWith('.' + d),
      )
    )
      throw Error()
    const result = await fetch(dest, { signal, redirect: 'manual', credentials: 'omit' })
    if (result.status === 200 && result.body) return result.body
    await result.body?.cancel()
    const redirect = result.headers.get('location')
    if (!redirect || ![301, 302, 303, 307, 308].includes(result.status)) throw Error()
    url = new URL(redirect, dest).href
  }
  throw Error()
}
export async function prepare(
  dir: string,
  source: string | undefined,
  signal: AbortSignal,
  progress: (n: number) => void,
) {
  await mkdir(dir, { recursive: true, mode: 0o700 })
  let loaded = 0
  for (const file of files) {
    signal.throwIfAborted()
    const final = join(dir, file.name),
      temp = final + '.partial'
    await rm(temp, { force: true })
    try {
      const hash = createHash('sha256')
      const output = await open(temp, 'wx', 0o600)
      let count = 0
      try {
        const input = source
          ? createReadStream(join(source, file.name), { signal })
          : await download(file.url, signal)
        for await (const chunk of input as AsyncIterable<Uint8Array>) {
          signal.throwIfAborted()
          count += chunk.byteLength
          if (count > file.size) throw Error()
          hash.update(chunk)
          await output.writeFile(chunk)
          progress(loaded + count)
        }
      } finally {
        await output.close()
      }
      signal.throwIfAborted()
      if (count !== file.size || hash.digest('hex') !== file.sha) throw Error()
      await rename(temp, final)
      loaded += count
    } finally {
      await rm(temp, { force: true })
    }
  }
}
