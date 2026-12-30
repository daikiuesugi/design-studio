import { createProjectDocument } from './projectDocument'
import { validateProjectDocument } from './projectDocumentValidation'
import { createStorageTestProject } from './storageTestFixture'

import type { SketchDocument } from './sketchDocument'

export type ProjectValidationTestResult = {
  title: string
  expectedAccepted: boolean
  accepted: boolean
  inputUnchanged: boolean
  passed: boolean
  error: string | null
}

export function runProjectValidationTests():
  ProjectValidationTestResult[] {
  const project = createStorageTestProject()

  function modifySketch(
    modify: (sketch: SketchDocument) => unknown,
  ) {
    return {
      ...project,
      sketches: project.sketches.map((sketch) => ({
        ...sketch,
        document: modify(sketch.document),
      })),
    }
  }

  const missingField: Record<string, unknown> = {
    ...project,
  }

  delete missingField.projectId

  const cases: {
    title: string
    expectedAccepted: boolean
    value: unknown
  }[] = [
    {
      title: '空の正常プロジェクト',
      expectedAccepted: true,
      value: createProjectDocument(),
    },
    {
      title: '長方形を含む正常プロジェクト',
      expectedAccepted: true,
      value: project,
    },
    {
      title: 'JSON変換後の復元',
      expectedAccepted: true,
      value: JSON.parse(JSON.stringify(project)),
    },
    {
      title: '未対応のスキーマバージョン',
      expectedAccepted: false,
      value: { ...project, schemaVersion: 999 },
    },
    {
      title: '必須項目の不足',
      expectedAccepted: false,
      value: missingField,
    },
    {
      title: 'スケッチIDの重複',
      expectedAccepted: false,
      value: {
        ...project,
        sketches: [
          ...project.sketches,
          ...project.sketches,
        ],
      },
    },
    {
      title: '点IDの重複',
      expectedAccepted: false,
      value: modifySketch((sketch) => ({
        ...sketch,
        points: sketch.points.map((point, index) =>
          index === 1
            ? { ...point, id: 'A' }
            : point,
        ),
      })),
    },
    {
      title: '異常な座標値',
      expectedAccepted: false,
      value: modifySketch((sketch) => ({
        ...sketch,
        points: sketch.points.map((point) => ({
          ...point,
          x: Number.NaN,
        })),
      })),
    },
    {
      title: '線分の参照切れ',
      expectedAccepted: false,
      value: modifySketch((sketch) => ({
        ...sketch,
        lines: sketch.lines.map((line, index) =>
          index === 0
            ? { ...line, endPointId: 'missing' }
            : line,
        ),
      })),
    },
    {
      title: '拘束の参照切れ',
      expectedAccepted: false,
      value: modifySketch((sketch) => ({
        ...sketch,
        constraints: [
          ...sketch.constraints,
          {
            id: 'invalid-constraint',
            kind: 'horizontal',
            lineId: 'missing',
          },
        ],
      })),
    },
    {
      title: '未対応の拘束種類',
      expectedAccepted: false,
      value: modifySketch((sketch) => ({
        ...sketch,
        constraints: [
          ...sketch.constraints,
          {
            id: 'unknown-constraint',
            kind: 'unknown',
          },
        ],
      })),
    },
    {
      title: '操作記録の参照切れ',
      expectedAccepted: false,
      value: {
        ...project,
        operationHistory: [
          ...project.operationHistory,
          {
            id: crypto.randomUUID(),
            kind: 'update-sketch',
            timestamp: new Date().toISOString(),
            sketchId: 'missing',
          },
        ],
      },
    },
    {
      title: 'スケッチ件数の上限超過',
      expectedAccepted: false,
      value: {
        ...project,
        sketches: Array.from(
          { length: 101 },
          () => project.sketches[0],
        ),
      },
    },
    {
      title: '不正な表示精度',
      expectedAccepted: false,
      value: {
        ...project,
        settings: {
          ...project.settings,
          decimalPlaces: -1,
        },
      },
    },
  ]

  return cases.map((test) => {
    const original = JSON.stringify(test.value)

    let accepted = false
    let error: string | null = null

    try {
      validateProjectDocument(test.value)
      accepted = true
    } catch (cause: unknown) {
      error = cause instanceof Error
        ? cause.message
        : String(cause)
    }

    const inputUnchanged =
      original === JSON.stringify(test.value)

    return {
      title: test.title,
      expectedAccepted: test.expectedAccepted,
      accepted,
      inputUnchanged,
      passed:
        accepted === test.expectedAccepted &&
        inputUnchanged,
      error,
    }
  })
}
