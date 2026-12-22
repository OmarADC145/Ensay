import { themeFiles } from '../protocol/connect.ts'
import { crc32, inflateRawSync } from 'node:zlib'
import { InspectionError } from './public-https.ts'

export const archiveLimit = 5 * 1024 * 1024
const safeText = new TextDecoder('utf8', { fatal: true })
function invalid(): never {
  throw new InspectionError(
    'Invalid or unsupported ZIP. Use an unencrypted ZIP with regular files, up to 128 entries for a static site or 1,024 for a theme. Limit 10 MiB unpacked.',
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
      u(end + 8) > 1024
    )
      invalid()
    let c = n(end + 16),
      total = 0
    const start = c
    if (c + n(end + 12) !== end) invalid()
    const names = new Set<string>()
    const ranges: [number, number][] = []
    const entries = new Map<string, { size: number; read: () => string }>()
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
      if (/(^|\/)package\.json$/i.test(path)) build = true
      if (!path.endsWith('/')) {
        const checksum = n(c + 16)
        entries.set(path, {
          size,
          read: () => {
            const data = b.subarray(pos, stop)
            const bytes =
              method === 8 ? inflateRawSync(data, { maxOutputLength: Math.max(1, size) }) : data
            if (bytes.length !== size || crc32(bytes) !== checksum) invalid()
            return safeText.decode(bytes)
          },
        })
      }
      c += 46 + key.length + u(c + 30) + u(c + 32)
    }
    if (c !== end) invalid()
    const keys = [...entries.keys()]
    const layouts = keys.filter((k) => /^(?:[^/]+\/)?layout\/theme\.liquid$/.test(k))
    if (layouts.length === 1) {
      const root = layouts[0].slice(0, -'layout/theme.liquid'.length)
      // Inventory only. Even syntactically valid theme content is never
      // decompressed, sent to a model, or presented as rendered evidence.
      const paths = keys
        .filter((k) => k.startsWith(root) && entries.get(k)!.size > 0)
        .map((k) => k.slice(root.length))
      return {
        theme: {
          files: paths.length,
          sections: paths.filter((k) => /^sections\/[^/]+\.liquid$/.test(k)).length,
          entries: themeFiles.map((path) => ({
            path,
            present: path.startsWith('templates/')
              ? paths.includes(path + '.json') || paths.includes(path + '.liquid')
              : paths.includes(path),
          })),
        },
      }
    }
    if (keys.some((k) => /\.liquid$/i.test(k)))
      throw new InspectionError(
        'Choose a single theme with layout/theme.liquid, or use the public storefront URL to inspect the rendered page.',
      )
    if (names.size > 128) invalid()
    // A source checkout may also contain a built export. Prefer one explicit
    // output directory and never build, run or inspect the surrounding project.
    const outputs = keys.filter((k) => /^(?:[^/]+\/)?(?:dist|build|out)\/index\.html$/.test(k))
    const index = outputs.length ? outputs : keys.filter((k) => /^(?:[^/]+\/)?index\.html$/.test(k))
    if (index.length !== 1 || (build && !outputs.length))
      throw new InspectionError(
        'Zip one published folder with index.html. Export the built HTML and CSS first, or inspect the public URL.',
      )
    const prefix = index[0].slice(0, -10)
    for (const [key, entry] of entries) {
      if (key !== index[0] && !(key.startsWith(prefix) && /\.css$/i.test(key))) continue
      if (entry.size > (key === index[0] ? 1048576 : 262144)) invalid()
      files.set(key, entry.read())
    }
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
