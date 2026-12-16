import { crc32, inflateRawSync } from 'node:zlib'
import { InspectionError } from './public-https.ts'

export const archiveLimit = 5 * 1024 * 1024
const safeText = new TextDecoder('utf8', { fatal: true })
function invalid(): never {
  throw new InspectionError(
    'Invalid or unsupported ZIP. Use an unencrypted ZIP with regular files, up to 128 entries and 10 MiB unpacked.',
  )
}
export function staticSite(b: Buffer) {
  try {
    // Strict single-disk subset. Never extract a path or interpret uploaded code.
    const u = (i: number) => b.readUInt16LE(i),
      n = (i: number) => b.readUInt32LE(i)
    const end = b.length - 22
    if (
      end < 0 ||
      b.length > archiveLimit ||
      n(end) !== 0x06054b50 ||
      n(end + 4) ||
      u(end + 20) ||
      u(end + 8) !== u(end + 10) ||
      u(end + 8) > 128
    )
      invalid()
    let c = n(end + 16),
      total = 0
    const start = c
    if (c + n(end + 12) !== end) invalid()
    const names = new Set<string>()
    const ranges: [number, number][] = []
    const files = new Map<string, string>()
    let build = false
    for (let i = 0; i < u(end + 8); i++) {
      if (n(c) !== 0x02014b50 || u(c + 34)) invalid()
      const at = n(c + 42),
        flags = u(c + 8),
        method = u(c + 10),
        size = n(c + 24),
        packed = n(c + 20)
      const key = b.subarray(c + 46, c + 46 + u(c + 28))
      const path = safeText.decode(key)
      const kind = (n(c + 38) >>> 16) & 0xf000
      if (
        !key.length ||
        key.length > 240 ||
        path !== path.normalize() ||
        /[\\:]/u.test(path) ||
        Array.from(path).some((ch) => ch.charCodeAt(0) < 32) ||
        path
          .replace(/\/$/, '')
          .split('/')
          .some((p) => !p || p === '.' || p === '..') ||
        names.has(path.toLowerCase())
      )
        invalid()
      names.add(path.toLowerCase())
      if (
        ![0, 0x4000, 0x8000].includes(kind) ||
        ![0, 8].includes(method) ||
        flags & ~0x80e ||
        n(at) !== 0x04034b50 ||
        u(at + 6) !== flags ||
        u(at + 8) !== method ||
        !b.subarray(at + 30, at + 30 + u(at + 26)).equals(key)
      )
        invalid()
      if (
        !(flags & 8) &&
        (n(at + 14) !== n(c + 16) || n(at + 18) !== packed || n(at + 22) !== size)
      )
        invalid()
      const pos = at + 30 + u(at + 26) + u(at + 28),
        stop = pos + packed
      total += size
      if (
        stop > start ||
        total > 10 * 1024 * 1024 ||
        size > Math.max(65536, packed * 150) ||
        ranges.some(([x, y]) => at < y && stop > x)
      )
        invalid()
      ranges.push([at, stop])
      if (/\.liquid$/i.test(path))
        throw new InspectionError(
          'Liquid requires Shopify to render it. Export a rendered static page or inspect the public storefront URL.',
        )
      if (/(^|\/)package\.json$/i.test(path)) build = true
      if (/(^|\/)index\.html$|\.css$/i.test(path)) {
        if (size > (/\.css$/i.test(path) ? 262144 : 1048576)) invalid()
        const data = b.subarray(pos, stop)
        const bytes =
          method === 8 ? inflateRawSync(data, { maxOutputLength: Math.max(1, size) }) : data
        if (bytes.length !== size || crc32(bytes) !== n(c + 16)) invalid()
        files.set(path, safeText.decode(bytes))
      }
      c += 46 + key.length + u(c + 30) + u(c + 32)
    }
    if (c !== end) invalid()
    const index = [...files.keys()].filter((k) => /^(?:[^/]+\/)?index\.html$/.test(k))
    if (index.length !== 1 || build)
      throw new InspectionError(
        'Zip the published static folder with one index.html. If your project needs a build, export the built HTML and CSS first.',
      )
    const prefix = index[0].slice(0, -10)
    return {
      body: files.get(index[0])!,
      style: (url: URL) => {
        const css = files.get(prefix + decodeURIComponent(url.pathname.slice(1)))
        return css === undefined ? null : { status: 200, type: 'text/css', body: css }
      },
    }
  } catch (e) {
    if (e instanceof InspectionError) throw e
    return invalid()
  }
}
