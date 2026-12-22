import { crc32, deflateRawSync } from 'node:zlib'
export function site(files: Record<string, string>) {
  const blocks: Buffer[] = [],
    dir: Buffer[] = []
  let offset = 0
  for (const [name, text] of Object.entries(files)) {
    const key = Buffer.from(name),
      data = Buffer.from(text),
      packed = deflateRawSync(data)
    const head = Buffer.alloc(30),
      info = Buffer.alloc(46)
    head.writeUInt32LE(0x04034b50)
    head.writeUInt16LE(20, 4)
    head.writeUInt16LE(8, 8)
    head.writeUInt32LE(crc32(data), 14)
    head.writeUInt32LE(packed.length, 18)
    head.writeUInt32LE(data.length, 22)
    head.writeUInt16LE(key.length, 26)
    info.writeUInt32LE(0x02014b50)
    head.copy(info, 6, 4)
    info.writeUInt32LE(offset, 42)
    blocks.push(head, key, packed)
    dir.push(info, key)
    offset += 30 + key.length + packed.length
  }
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50)
  end.writeUInt16LE(dir.length / 2, 8)
  end.writeUInt16LE(dir.length / 2, 10)
  end.writeUInt32LE(Buffer.concat(dir).length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...blocks, ...dir, end])
}
