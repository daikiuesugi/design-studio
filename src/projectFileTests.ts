import { zipSync } from 'fflate'

import {
  encodeProjectFile,
  decodeProjectFile,
  sha256Hex,
  type ProjectFileManifest,
} from './projectFile'

import {
  encodeProjectZip,
  decodeProjectZip,
  MAX_ARCHIVE_BYTES,
  MAX_MANIFEST_BYTES,
} from './projectZipContainer'

import { createStorageTestProject } from './storageTestFixture'

export type ProjectFileTestResult = {
  title: string
  passed: boolean
  detail: string
}

export type ProjectFileTestSummary = {
  archiveBytes: number
  results: ProjectFileTestResult[]
}

function verify(
  condition: unknown,
  message: string,
): asserts condition {
  if (!condition) {
    throw new Error(message)
  }
}

function duplicateFilename(
  archive: Uint8Array,
): Uint8Array {
  const bytes = new Uint8Array(archive)
  const view = new DataView(bytes.buffer)

  const start = view.getUint32(
    bytes.length - 22 + 16,
    true,
  )

  const firstNameLength =
    view.getUint16(start + 28, true)

  const second = start + 46 + firstNameLength

  const localOffset =
    view.getUint32(second + 42, true)

  const replacement = new TextEncoder()
    .encode('project.json')

  verify(
    view.getUint16(second + 28, true) ===
      replacement.length,
    'テスト用ファイル名の長さが不正です。',
  )

  bytes.set(replacement, second + 46)
  bytes.set(replacement, localOffset + 30)

  return bytes
}

export async function runProjectFileTests():
  Promise<ProjectFileTestSummary> {
  const source = createStorageTestProject()

  const original = JSON.stringify(source)

  const archive = await encodeProjectFile(source)

  const entries = decodeProjectZip(archive)

  const encoder = new TextEncoder()

  const manifest = JSON.parse(
    new TextDecoder().decode(entries['manifest.json']),
  ) as ProjectFileManifest

  const results: ProjectFileTestResult[] = []

  function repack(
    metadata: unknown,
    project = entries['project.json'],
  ): Uint8Array {
    return encodeProjectZip({
      'manifest.json': encoder.encode(
        JSON.stringify(metadata),
      ),
      'project.json': project,
    })
  }

  async function repackWithHash(
    project: Uint8Array,
  ): Promise<Uint8Array> {
    return repack({
      ...manifest,
      resources: [
        {
          path: 'project.json',
          sizeBytes: project.length,
          sha256: await sha256Hex(project),
        },
      ],
    }, project)
  }

  async function test(
    title: string,
    action: () => Promise<string>,
  ) {
    try {
      results.push({
        title,
        passed: true,
        detail: await action(),
      })
    } catch (error: unknown) {
      results.push({
        title,
        passed: false,
        detail: error instanceof Error
          ? error.message
          : String(error),
      })
    }
  }

  await test('正常ファイルの完全復元', async () => {
    const decoded = await decodeProjectFile(archive)

    verify(
      JSON.stringify(decoded.document) === original,
      '復元データが一致しません。',
    )

    verify(
      JSON.stringify(source) === original,
      '元データが変更されました。',
    )

    return 'プロジェクト全体の一致・元データ保護を確認。'
  })

  const cases: {
    title: string
    expectedError: string
    bytes: () => Uint8Array | Promise<Uint8Array>
  }[] = [
    {
      title: '途中で切断されたZIP',
      expectedError: 'ZIP終了レコード',
      bytes: () => archive.slice(0, -1),
    },
    {
      title: 'CRC32による破損検出',
      expectedError: 'ZIPデータが破損',
      bytes: () => {
        const bytes = new Uint8Array(archive)
        const view = new DataView(bytes.buffer)

        const offset =
          30 +
          view.getUint16(26, true) +
          view.getUint16(28, true)

        const value = bytes[offset]

        verify(value !== undefined, '破損位置が不正です。')

        bytes[offset] = value ^ 1

        return bytes
      },
    },
    {
      title: 'ZIP容量上限の超過',
      expectedError: 'ZIPファイルの容量',
      bytes: () => new Uint8Array(MAX_ARCHIVE_BYTES + 1),
    },
    {
      title: 'manifest容量上限の超過',
      expectedError: 'ファイル容量が上限',
      bytes: () => zipSync({
        'manifest.json':
          new Uint8Array(MAX_MANIFEST_BYTES + 1),
        'project.json': entries['project.json'],
      }, { level: 0 }),
    },
    {
      title: '必須ファイルの不足',
      expectedError: '未対応のZIP構造',
      bytes: () => zipSync({
        'project.json': entries['project.json'],
      }, { level: 0 }),
    },
    {
      title: '余分なファイルの混入',
      expectedError: '未対応のZIP構造',
      bytes: () => zipSync({
        ...entries,
        'extra.txt': encoder.encode('extra'),
      }, { level: 0 }),
    },
    {
      title: '不正なファイルパス',
      expectedError: '許可されていないZIPファイル名',
      bytes: () => zipSync({
        'manifest.json': entries['manifest.json'],
        '../project.json': entries['project.json'],
      }, { level: 0 }),
    },
    {
      title: 'ZIP内のファイル名重複',
      expectedError: '重複ファイル',
      bytes: () => duplicateFilename(
        zipSync({
          'project.json': entries['project.json'],
          'project2.csv': entries['project.json'],
        }, { level: 0 }),
      ),
    },
    {
      title: '未対応の圧縮方式',
      expectedError: '未対応の圧縮方式',
      bytes: () => zipSync(entries, { level: 6 }),
    },
    {
      title: '未対応のファイルバージョン',
      expectedError: '未対応の専用ファイル形式',
      bytes: () => repack({
        ...manifest,
        formatVersion: 999,
      }),
    },
    {
      title: 'SHA-256の不一致',
      expectedError: 'SHA-256が一致しません',
      bytes: () => {
        const changed = structuredClone(source)

        changed.settings.decimalPlaces = 4

        return repack(
          manifest,
          encoder.encode(JSON.stringify(changed)),
        )
      },
    },
    {
      title: 'manifestの容量情報不一致',
      expectedError: 'ファイルサイズが一致しません',
      bytes: () => repack({
        ...manifest,
        resources: [
          {
            ...manifest.resources[0],
            sizeBytes:
              manifest.resources[0].sizeBytes + 1,
          },
        ],
      }),
    },
    {
      title: 'プロジェクトIDの不一致',
      expectedError: 'プロジェクト情報が一致しません',
      bytes: () => repack({
        ...manifest,
        projectId: 'different-project',
      }),
    },
    {
      title: '不正なプロジェクト設定',
      expectedError: 'プロジェクト設定が不正',
      bytes: () => {
        const invalid = structuredClone(source)

        invalid.settings.decimalPlaces = -1

        return repackWithHash(
          encoder.encode(JSON.stringify(invalid)),
        )
      },
    },
    {
      title: '不正なJSONデータ',
      expectedError: '',
      bytes: () => repackWithHash(
        encoder.encode('{invalid-json'),
      ),
    },
  ]

  for (const item of cases) {
    await test(item.title, async () => {
      const bytes = await item.bytes()

      let detectedError: string | null = null

      try {
        await decodeProjectFile(bytes)
      } catch (error: unknown) {
        detectedError = error instanceof Error
          ? error.message
          : String(error)
      }

      verify(
        detectedError !== null,
        '異常ファイルが受理されました。',
      )

      verify(
        detectedError.includes(item.expectedError),
        `想定外の拒否理由: ${detectedError}`,
      )

      return detectedError
    })
  }

  return {
    archiveBytes: archive.length,
    results,
  }
}
