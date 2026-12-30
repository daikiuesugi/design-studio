import type { SketchDocument } from './sketchDocument'

export const PROJECT_SCHEMA_VERSION = 1

export const PROJECT_APP_VERSION = '0.0.1-dev.9'

export type ProjectSketch = {
  id: string
  name: string
  planeRef: 'XY'
  document: SketchDocument
  solverState:
    | 'unverified'
    | 'under-constrained'
    | 'fully-constrained'
}

export type ProjectHistoryEntry =
  | {
      id: string
      kind: 'create-project'
      timestamp: string
    }
  | {
      id: string
      kind: 'update-sketch'
      timestamp: string
      sketchId: string
    }

export type ProjectSettings = {
  displayUnit: 'mm'
  decimalPlaces: number
}

export type ProjectDocument = {
  schemaVersion: typeof PROJECT_SCHEMA_VERSION
  appVersion: string

  projectId: string
  name: string
  units: 'mm'

  timestamps: {
    createdAt: string
    updatedAt: string
  }

  rootAssemblyId: null

  sketches: ProjectSketch[]

  operationHistory: ProjectHistoryEntry[]

  settings: ProjectSettings
}

export function createProjectDocument(
  name = '無題のプロジェクト',
): ProjectDocument {
  const projectName = name.trim()

  if (!projectName || projectName.length > 120) {
    throw new Error(
      'プロジェクト名は1〜120文字で指定してください。',
    )
  }

  const timestamp = new Date().toISOString()

  return {
    schemaVersion: PROJECT_SCHEMA_VERSION,
    appVersion: PROJECT_APP_VERSION,

    projectId: crypto.randomUUID(),
    name: projectName,
    units: 'mm',

    timestamps: {
      createdAt: timestamp,
      updatedAt: timestamp,
    },

    rootAssemblyId: null,

    sketches: [],

    operationHistory: [
      {
        id: crypto.randomUUID(),
        kind: 'create-project',
        timestamp,
      },
    ],

    settings: {
      displayUnit: 'mm',
      decimalPlaces: 3,
    },
  }
}
