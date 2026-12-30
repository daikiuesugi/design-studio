import {
  PROJECT_APP_VERSION,
  PROJECT_SCHEMA_VERSION,
  type ProjectDocument,
} from './projectDocument'

import { validateProjectDocument } from './projectDocumentValidation'

import {
  encodeProjectZip,
  decodeProjectZip,
  MAX_PROJECT_BYTES,
} from './projectZipContainer'

export const PROJECT_FILE_EXTENSION = '.dstudio'

export type ProjectFileManifest = {
  format: 'DESIGN_STUDIO'
  formatVersion: 1
  schemaVersion: typeof PROJECT_SCHEMA_VERSION
  appVersion: string
  projectId: string
  exportedAt: string
  resources: [
    {
      path: 'project.json'
      sizeBytes: number
      sha256: string
    },
  ]
}

export type DecodedProjectFile = {
  manifest: ProjectFileManifest
  document: ProjectDocument
}

function check(
  condition: unknown,
  message: string,
): asserts condition {
  if (!condition) {
    throw new Error(message)
  }
}

function object(
  value: unknown,
  fields: string[],
): Record<string, unknown> {
  check(
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value),
    'manifestの形式が不正です。',
  )

  const record = value as Record<string, unknown>

  check(
    Object.keys(record).length === fields.length &&
    fields.every((field) =>
      Object.hasOwn(record, field),
    ),
    'manifestの項目が不正です。',
  )

  return record
}

export async function sha256Hex(
  bytes: Uint8Array,
): Promise<string> {
  const hash = await crypto.subtle.digest(
    'SHA-256',
    new Uint8Array(bytes),
  )

  return Array.from(new Uint8Array(hash))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

function parseJson(bytes: Uint8Array): unknown {
  const text = new TextDecoder(
    'utf-8',
    { fatal: true },
  ).decode(bytes)

  return JSON.parse(text) as unknown
}

function validateManifest(
  value: unknown,
): asserts value is ProjectFileManifest {
  const manifest = object(value, [
    'format',
    'formatVersion',
    'schemaVersion',
    'appVersion',
    'projectId',
    'exportedAt',
    'resources',
  ])

  check(
    manifest.format === 'DESIGN_STUDIO' &&
    manifest.formatVersion === 1 &&
    manifest.schemaVersion === PROJECT_SCHEMA_VERSION,
    '未対応の専用ファイル形式です。',
  )

  check(
    typeof manifest.appVersion === 'string' &&
    manifest.appVersion.length > 0 &&
    manifest.appVersion.length <= 64 &&
    typeof manifest.projectId === 'string' &&
    manifest.projectId.trim().length > 0 &&
    manifest.projectId.length <= 128 &&
    typeof manifest.exportedAt === 'string',
    'manifestの基本情報が不正です。',
  )

  const exportedAt = Date.parse(manifest.exportedAt)

  check(
    Number.isFinite(exportedAt) &&
    new Date(exportedAt).toISOString() ===
      manifest.exportedAt,
    'ファイル保存日時が不正です。',
  )

  check(
    Array.isArray(manifest.resources) &&
    manifest.resources.length === 1,
    'manifestの資源一覧が不正です。',
  )

  const resource = object(
    manifest.resources[0],
    ['path', 'sizeBytes', 'sha256'],
  )

  check(
    resource.path === 'project.json' &&
    typeof resource.sizeBytes === 'number' &&
    Number.isSafeInteger(resource.sizeBytes) &&
    resource.sizeBytes > 0 &&
    resource.sizeBytes <= MAX_PROJECT_BYTES &&
    typeof resource.sha256 === 'string' &&
    /^[0-9a-f]{64}$/.test(resource.sha256),
    'manifestの資源情報が不正です。',
  )
}

export async function encodeProjectFile(
  source: ProjectDocument,
): Promise<Uint8Array> {
  const document = structuredClone(source)

  validateProjectDocument(document)

  const encoder = new TextEncoder()

  const projectBytes = encoder.encode(
    JSON.stringify(document),
  )

  check(
    projectBytes.length <= MAX_PROJECT_BYTES,
    'プロジェクト容量が上限を超えています。',
  )

  const manifest: ProjectFileManifest = {
    format: 'DESIGN_STUDIO',
    formatVersion: 1,
    schemaVersion: PROJECT_SCHEMA_VERSION,
    appVersion: PROJECT_APP_VERSION,
    projectId: document.projectId,
    exportedAt: new Date().toISOString(),

    resources: [
      {
        path: 'project.json',
        sizeBytes: projectBytes.length,
        sha256: await sha256Hex(projectBytes),
      },
    ],
  }

  return encodeProjectZip({
    'manifest.json': encoder.encode(
      JSON.stringify(manifest),
    ),
    'project.json': projectBytes,
  })
}

export async function decodeProjectFile(
  bytes: Uint8Array,
): Promise<DecodedProjectFile> {
  const entries = decodeProjectZip(bytes)

  const manifest = parseJson(
    entries['manifest.json'],
  )

  validateManifest(manifest)

  const projectBytes = entries['project.json']

  const resource = manifest.resources[0]

  check(
    resource.sizeBytes === projectBytes.length,
    'プロジェクトのファイルサイズが一致しません。',
  )

  check(
    resource.sha256 === await sha256Hex(projectBytes),
    'プロジェクトのSHA-256が一致しません。',
  )

  const document = parseJson(projectBytes)

  validateProjectDocument(document)

  check(
    document.projectId === manifest.projectId &&
    document.schemaVersion === manifest.schemaVersion,
    'manifestとプロジェクト情報が一致しません。',
  )

  return {
    manifest,
    document,
  }
}
