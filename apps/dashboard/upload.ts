// CDP can omit file-backed POST bodies. In the private desktop window the host
// pulls bounded slices of the exact File already chosen in this page.
declare global {
  interface Window {
    ensayUploads?: Map<string, Blob>
  }
}
export async function upload(path: string, options: RequestInit) {
  if (location.hostname !== 'ensay.invalid' || !(options.body instanceof Blob))
    return fetch(path, options)
  const id = crypto.randomUUID()
  const files = (window.ensayUploads ??= new Map())
  files.set(id, options.body)
  try {
    const headers = new Headers(options.headers)
    headers.set('x-ensay-upload', id)
    headers.set('x-ensay-size', String(options.body.size))
    return await fetch(path, { ...options, headers, body: undefined })
  } finally {
    files.delete(id)
  }
}

// A native download may bypass Chromium request interception. Fetch a proof
// through the same private bridge and hand Chromium an in-memory download.
if (location.hostname === 'ensay.invalid') {
  document.addEventListener('click', async (event) => {
    const link =
      event.target instanceof Element
        ? event.target.closest<HTMLAnchorElement>('a[download]')
        : null
    if (
      !link ||
      link.origin !== location.origin ||
      !/^\/api\/runs\/[a-f0-9-]{36}\/proof$/.test(link.pathname)
    )
      return
    event.preventDefault()
    try {
      const response = await fetch(link.pathname, { redirect: 'error' })
      if (!response.ok) throw Error()
      const anchor = document.createElement('a')
      const url = URL.createObjectURL(await response.blob())
      anchor.href = url
      anchor.download = 'ensay.proof'
      anchor.click()
      setTimeout(() => URL.revokeObjectURL(url), 10000)
    } catch {
      window.dispatchEvent(
        new CustomEvent('ensay-export', {
          detail: 'Export failed. Check that this run and its screenshots are still available.',
        }),
      )
    }
  })
}
