import {
  createProjectDocument,
  type ProjectDocument,
} from './projectDocument'

import type { SketchDocument } from './sketchDocument'

export function createStorageTestProject(): ProjectDocument {
  const project = createProjectDocument(
    '保存検証プロジェクト',
  )

  const document: SketchDocument = {
    schemaVersion: 1,
    units: 'mm',

    points: [
      { id: 'A', x: 0, y: 0, fixed: true },
      { id: 'B', x: 40, y: 0, fixed: false },
      { id: 'C', x: 40, y: 30, fixed: false },
      { id: 'D', x: 0, y: 30, fixed: false },
    ],

    lines: [
      { id: 'AB', startPointId: 'A', endPointId: 'B' },
      { id: 'BC', startPointId: 'B', endPointId: 'C' },
      { id: 'CD', startPointId: 'C', endPointId: 'D' },
      { id: 'DA', startPointId: 'D', endPointId: 'A' },
    ],

    constraints: [
      { id: 'H1', kind: 'horizontal', lineId: 'AB' },
      { id: 'H2', kind: 'horizontal', lineId: 'CD' },
      { id: 'V1', kind: 'vertical', lineId: 'BC' },
      { id: 'V2', kind: 'vertical', lineId: 'DA' },
      {
        id: 'width',
        kind: 'distance-x',
        pointIds: ['A', 'B'],
        value: 40,
      },
      {
        id: 'height',
        kind: 'distance-y',
        pointIds: ['B', 'C'],
        value: 30,
      },
    ],
  }

  const sketchId = crypto.randomUUID()

  project.sketches.push({
    id: sketchId,
    name: '長方形',
    planeRef: 'XY',
    document,
    solverState: 'unverified',
  })

  const timestamp = new Date().toISOString()

  project.operationHistory.push({
    id: crypto.randomUUID(),
    kind: 'update-sketch',
    timestamp,
    sketchId,
  })

  project.timestamps.updatedAt = timestamp

  return project
}
