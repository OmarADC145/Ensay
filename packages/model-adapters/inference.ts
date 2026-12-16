import { Worker } from 'node:worker_threads'
import { z } from 'zod'
export const providers = z.enum(['local', 'openai', 'llama'])
export type Provider = z.infer<typeof providers>
export const models = {
  local: 'all-MiniLM-L6-v2 · ONNX int8',
  openai: 'text-embedding-3-small',
  llama: 'ensay-minilm',
}
export const endpoints = {
  openai: 'https://api.openai.com/v1/embeddings',
  llama: 'http://127.0.0.1:18080/v1/embeddings',
}
export class ModelError extends Error {}
async function local(dir: string, texts: string[], signal: AbortSignal) {
  signal.throwIfAborted()
  const worker = new Worker(new URL('./embed-worker.ts', import.meta.url), {
    workerData: { dir, texts },
  })
  const stop = () => {
    void worker.terminate()
  }
  try {
    return await new Promise<number[][]>((resolve, reject) => {
      signal.addEventListener('abort', stop, { once: true })
      worker.once('message', resolve)
      worker.once('error', reject)
      worker.once('exit', () =>
        reject(new ModelError('The local model stopped before producing a result.')),
      )
    })
  } finally {
    signal.removeEventListener('abort', stop)
    await worker.terminate()
  }
}
export async function infer(
  provider: Provider,
  dir: string,
  input: string[],
  key: string,
  signal: AbortSignal,
) {
  if (provider === 'local') return local(dir, input, signal)
  if (!key) throw new ModelError('Enter a key for the selected API in Settings.')
  const result = await fetch(endpoints[provider], {
    method: 'POST',
    signal,
    redirect: 'error',
    credentials: 'omit',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
    body: JSON.stringify({ model: models[provider], input, encoding_format: 'float' }),
  })
  if (!result.ok || !result.body) {
    await result.body?.cancel()
    if ([401, 403].includes(result.status))
      throw new ModelError('API key rejected. Check the key and its permissions.')
    if (result.status === 429)
      throw new ModelError('Usage or rate limit reached. Check the provider quota before retrying.')
    throw new ModelError('The embedding service is unavailable. Check the provider and model.')
  }
  const chunks: Buffer[] = []
  let received = 0
  for await (const chunk of result.body) {
    received += chunk.length
    if (received > 1024 * 1024) throw new ModelError('The API response exceeded the allowed size.')
    chunks.push(Buffer.from(chunk))
  }
  const response = z
    .object({
      data: z
        .array(
          z.object({
            index: z.int(),
            embedding: z.array(z.number()).length(provider === 'openai' ? 1536 : 384),
          }),
        )
        .length(input.length),
    })
    .parse(JSON.parse(Buffer.concat(chunks).toString('utf8')))
  if (response.data.some((r, i) => r.index !== i || Math.hypot(...r.embedding) === 0))
    throw new ModelError('The service returned unmatched evidence. No explanation was produced.')
  return response.data.map((r) => r.embedding)
}
