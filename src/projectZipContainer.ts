import { zipSync, unzipSync } from 'fflate'

export const MAX_ARCHIVE_BYTES = 10 * 1024 * 1024
export const MAX_PROJECT_BYTES = 8 * 1024 * 1024
export const MAX_MANIFEST_BYTES = 16 * 1024

type EntryName = 'manifest.json' | 'project.json'

export type ProjectZipEntries =
  Record<EntryName, Uint8Array>

type ZipEntry = {
  name: EntryName
  size: number
  crc: number
  start: number
  end: number
}

function check(
  condition: unknown,
  message: string,
): asserts condition {
  if (!condition) {
    throw new Error(message)
  }
}

function limitFor(name: EntryName): number {
  return name === 'manifest.json'
    ? MAX_MANIFEST_BYTES
    : MAX_PROJECT_BYTES
}

function readName(
  bytes: Uint8Array,
): EntryName {
  const name = new TextDecoder(
    'utf-8',
    { fatal: true },
  ).decode(bytes)

  check(
    name === 'manifest.json' ||
    name === 'project.json',
    '許可されていないZIPファイル名です。',
  )

  return name
}

function inspectZip(
  bytes: Uint8Array,
): ZipEntry[] {
  check(
    bytes.length >= 22 &&
    bytes.length <= MAX_ARCHIVE_BYTES,
    'ZIPファイルの容量が不正です。',
  )

  const view = new DataView(
    bytes.buffer,
    bytes.byteOffset,
    bytes.byteLength,
  )

  const u16 = (offset: number) =>
    view.getUint16(offset, true)

  const u32 = (offset: number) =>
    view.getUint32(offset, true)

  const endRecord = bytes.length - 22

  check(
    u32(endRecord) === 0x06054b50,
    'ZIP終了レコードが不正です。',
  )

  check(
    u16(endRecord + 4) === 0 &&
    u16(endRecord + 6) === 0 &&
    u16(endRecord + 8) === 2 &&
    u16(endRecord + 10) === 2 &&
    u16(endRecord + 20) === 0,
    '未対応のZIP構造です。',
  )

  const directorySize = u32(endRecord + 12)
  const directoryStart = u32(endRecord + 16)

  check(
    directoryStart + directorySize === endRecord,
    'ZIPディレクトリの位置が不正です。',
  )

  const entries: ZipEntry[] = []
  const names = new Set<EntryName>()

  let offset = directoryStart

  for (let i = 0; i < 2; i++) {
    check(
      offset + 46 <= endRecord &&
      u32(offset) === 0x02014b50,
      'ZIP中央ヘッダーが不正です。',
    )

    const flags = u16(offset + 8)
    const compression = u16(offset + 10)
    const crc = u32(offset + 16)
    const size = u32(offset + 20)
    const originalSize = u32(offset + 24)

    const nameLength = u16(offset + 28)
    const extraLength = u16(offset + 30)
    const commentLength = u16(offset + 32)
    const localOffset = u32(offset + 42)

    check(
      (flags & ~0x0800) === 0 &&
      compression === 0 &&
      size === originalSize &&
      extraLength === 0 &&
      commentLength === 0 &&
      u16(offset + 34) === 0,
      '未対応の圧縮方式またはZIPオプションです。',
    )

    const next = offset + 46 + nameLength

    check(
      next <= endRecord,
      'ZIPファイル名の位置が不正です。',
    )

    const name = readName(
      bytes.subarray(offset + 46, next),
    )

    check(
      !names.has(name),
      'ZIP内に重複ファイルがあります。',
    )

    names.add(name)

    check(
      size > 0 && size <= limitFor(name),
      'ZIP内のファイル容量が上限を超えています。',
    )

    check(
      localOffset + 30 <= directoryStart &&
      u32(localOffset) === 0x04034b50,
      'ZIPローカルヘッダーが不正です。',
    )

    check(
      u16(localOffset + 6) === flags &&
      u16(localOffset + 8) === compression &&
      u32(localOffset + 14) === crc &&
      u32(localOffset + 18) === size &&
      u32(localOffset + 22) === originalSize &&
      u16(localOffset + 28) === 0,
      'ZIPヘッダーの情報が一致しません。',
    )

    const localNameLength =
      u16(localOffset + 26)

    const contentStart =
      localOffset + 30 + localNameLength

    const contentEnd = contentStart + size

    check(
      localNameLength === nameLength &&
      contentEnd <= directoryStart,
      'ZIPデータの位置が不正です。',
    )

    check(
      readName(
        bytes.subarray(
          localOffset + 30,
          contentStart,
        ),
      ) === name,
      'ZIPファイル名が一致しません。',
    )

    entries.push({
      name,
      size,
      crc,
      start: localOffset,
      end: contentEnd,
    })

    offset = next
  }

  check(
    offset === endRecord &&
    names.size === 2,
    'ZIPのファイル構造が不正です。',
  )

  let expected = 0

  for (const entry of [...entries].sort(
    (a, b) => a.start - b.start,
  )) {
    check(
      entry.start === expected,
      '余分なZIPデータが存在します。',
    )

    expected = entry.end
  }

  check(
    expected === directoryStart,
    'ZIPデータの配置が不正です。',
  )

  return entries
}

const crcTable = new Uint32Array(256)

for (let i = 0; i < 256; i++) {
  let value = i

  for (let bit = 0; bit < 8; bit++) {
    value = (value & 1)
      ? (value >>> 1) ^ 0xedb88320
      : value >>> 1
  }

  crcTable[i] = value >>> 0
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff

  for (const byte of bytes) {
    crc = (crc >>> 8) ^
      (crcTable[(crc ^ byte) & 0xff] ?? 0)
  }

  return (crc ^ 0xffffffff) >>> 0
}

export function encodeProjectZip(
  entries: ProjectZipEntries,
): Uint8Array {
  for (const name of [
    'manifest.json',
    'project.json',
  ] as const) {
    check(
      entries[name].length > 0 &&
      entries[name].length <= limitFor(name),
      '保存ファイルの容量が上限を超えています。',
    )
  }

  const bytes = zipSync({
    'manifest.json': entries['manifest.json'],
    'project.json': entries['project.json'],
  }, {
    level: 0,
  })

  inspectZip(bytes)

  return bytes
}

export function decodeProjectZip(
  bytes: Uint8Array,
): ProjectZipEntries {
  const entries = inspectZip(bytes)

  const seen = new Set<string>()

  const files = unzipSync(bytes, {
    filter: (file) => {
      const entry = entries.find(
        (entry) => entry.name === file.name,
      )

      check(
        entry &&
        !seen.has(file.name) &&
        file.compression === 0 &&
        file.size === entry.size &&
        file.originalSize === entry.size,
        'ZIP展開情報が不正です。',
      )

      seen.add(file.name)

      return true
    },
  })

  check(seen.size === 2, 'ZIP展開に失敗しました。')

  for (const entry of entries) {
    const data = files[entry.name]

    check(
      data &&
      data.length === entry.size &&
      crc32(data) === entry.crc,
      'ZIPデータが破損しています。',
    )
  }

  const manifest = files['manifest.json']
  const project = files['project.json']

  check(manifest && project, '必須ファイルがありません。')

  return {
    'manifest.json': manifest,
    'project.json': project,
  }
}
