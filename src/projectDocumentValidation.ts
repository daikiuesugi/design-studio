import {
  PROJECT_SCHEMA_VERSION,
  type ProjectDocument,
} from './projectDocument'

import {
  validateSketchDocument,
  type SketchDocument,
} from './sketchDocument'

function object(
  value: unknown,
  fields: string[],
): Record<string, unknown> {
  if (
    typeof value !== 'object' ||
    value === null ||
    Array.isArray(value)
  ) {
    throw new Error('データ形式が不正です。')
  }

  const record = value as Record<string, unknown>

  const keys = Object.keys(record)

  if (
    keys.length !== fields.length ||
    fields.some((field) =>
      !Object.hasOwn(record, field),
    )
  ) {
    throw new Error(
      '必須項目の不足または未知の項目があります。',
    )
  }

  return record
}

function array(
  value: unknown,
  max: number,
): unknown[] {
  if (!Array.isArray(value) || value.length > max) {
    throw new Error('配列の形式または件数が不正です。')
  }

  return value
}

function text(
  value: unknown,
  max: number,
): string {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    value.length > max
  ) {
    throw new Error('文字列が不正です。')
  }

  return value
}

function id(value: unknown): string {
  return text(value, 128)
}

function number(value: unknown): number {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    Math.abs(value) > 1_000_000_000
  ) {
    throw new Error('数値が不正です。')
  }

  return value
}

function timestamp(value: unknown): number {
  const source = text(value, 32)
  const time = Date.parse(source)

  if (
    !Number.isFinite(time) ||
    new Date(time).toISOString() !== source
  ) {
    throw new Error('日時の形式が不正です。')
  }

  return time
}

function registerId(
  ids: Set<string>,
  value: unknown,
): string {
  const result = id(value)

  if (ids.has(result)) {
    throw new Error(`IDが重複しています: ${result}`)
  }

  ids.add(result)

  return result
}

function pair(value: unknown) {
  const items = array(value, 2)

  if (items.length !== 2) {
    throw new Error('参照IDの件数が不正です。')
  }

  items.forEach(id)
}

function validateSketchPayload(
  value: unknown,
): number {
  const sketch = object(value, [
    'schemaVersion',
    'units',
    'points',
    'lines',
    'constraints',
  ])

  if (
    sketch.schemaVersion !== 1 ||
    sketch.units !== 'mm'
  ) {
    throw new Error('未対応のスケッチ形式です。')
  }

  const points = array(sketch.points, 10000)
  const lines = array(sketch.lines, 10000)
  const constraints = array(sketch.constraints, 10000)

  for (const value of points) {
    const point = object(value, [
      'id', 'x', 'y', 'fixed',
    ])

    id(point.id)
    number(point.x)
    number(point.y)

    if (typeof point.fixed !== 'boolean') {
      throw new Error('固定点の設定が不正です。')
    }
  }

  for (const value of lines) {
    const line = object(value, [
      'id', 'startPointId', 'endPointId',
    ])

    id(line.id)
    id(line.startPointId)
    id(line.endPointId)
  }

  for (const value of constraints) {
    if (
      typeof value !== 'object' ||
      value === null ||
      !('kind' in value)
    ) {
      throw new Error('拘束データが不正です。')
    }

    switch (value.kind) {
      case 'coincident': {
        const item = object(value, [
          'id', 'kind', 'pointIds',
        ])

        id(item.id)
        pair(item.pointIds)
        break
      }

      case 'horizontal':
      case 'vertical': {
        const item = object(value, [
          'id', 'kind', 'lineId',
        ])

        id(item.id)
        id(item.lineId)
        break
      }

      case 'parallel':
      case 'perpendicular': {
        const item = object(value, [
          'id', 'kind', 'lineIds',
        ])

        id(item.id)
        pair(item.lineIds)
        break
      }

      case 'distance':
      case 'distance-x':
      case 'distance-y': {
        const item = object(value, [
          'id', 'kind', 'pointIds', 'value',
        ])

        id(item.id)
        pair(item.pointIds)
        number(item.value)
        break
      }

      case 'coordinate-x':
      case 'coordinate-y': {
        const item = object(value, [
          'id', 'kind', 'pointId', 'value',
        ])

        id(item.id)
        id(item.pointId)
        number(item.value)
        break
      }

      default:
        throw new Error('未対応の拘束種類です。')
    }
  }

  validateSketchDocument(value as SketchDocument)

  return points.length +
    lines.length +
    constraints.length
}

export function validateProjectDocument(
  value: unknown,
): asserts value is ProjectDocument {
  if (
    typeof value !== 'object' ||
    value === null ||
    !('schemaVersion' in value) ||
    value.schemaVersion !== PROJECT_SCHEMA_VERSION
  ) {
    throw new Error(
      'このプロジェクトのスキーマには対応していません。',
    )
  }

  const project = object(value, [
    'schemaVersion',
    'appVersion',
    'projectId',
    'name',
    'units',
    'timestamps',
    'rootAssemblyId',
    'sketches',
    'operationHistory',
    'settings',
  ])

  text(project.appVersion, 64)
  text(project.name, 120)

  const ids = new Set<string>()
  const sketchIds = new Set<string>()

  registerId(ids, project.projectId)

  if (
    project.units !== 'mm' ||
    project.rootAssemblyId !== null
  ) {
    throw new Error('未対応のプロジェクト形式です。')
  }

  const dates = object(project.timestamps, [
    'createdAt',
    'updatedAt',
  ])

  if (
    timestamp(dates.updatedAt) <
    timestamp(dates.createdAt)
  ) {
    throw new Error('更新日時が不正です。')
  }

  const sketches = array(project.sketches, 100)

  let totalEntities = 0

  for (const value of sketches) {
    const sketch = object(value, [
      'id',
      'name',
      'planeRef',
      'document',
      'solverState',
    ])

    sketchIds.add(registerId(ids, sketch.id))

    text(sketch.name, 120)

    if (sketch.planeRef !== 'XY') {
      throw new Error('未対応のスケッチ平面です。')
    }

    if (
      sketch.solverState !== 'unverified' &&
      sketch.solverState !== 'under-constrained' &&
      sketch.solverState !== 'fully-constrained'
    ) {
      throw new Error('拘束状態が不正です。')
    }

    totalEntities +=
      validateSketchPayload(sketch.document)

    if (totalEntities > 100000) {
      throw new Error('スケッチ要素数が上限を超えています。')
    }
  }

  const history = array(project.operationHistory, 10000)

  let createCount = 0

  for (const value of history) {
    if (
      typeof value !== 'object' ||
      value === null ||
      !('kind' in value)
    ) {
      throw new Error('操作記録が不正です。')
    }

    if (value.kind === 'create-project') {
      const entry = object(value, [
        'id', 'kind', 'timestamp',
      ])

      registerId(ids, entry.id)
      timestamp(entry.timestamp)
      createCount++
    } else if (value.kind === 'update-sketch') {
      const entry = object(value, [
        'id', 'kind', 'timestamp', 'sketchId',
      ])

      registerId(ids, entry.id)
      timestamp(entry.timestamp)

      if (!sketchIds.has(id(entry.sketchId))) {
        throw new Error('操作記録の参照切れです。')
      }
    } else {
      throw new Error('未対応の操作記録です。')
    }
  }

  if (createCount !== 1) {
    throw new Error('プロジェクト作成記録が不正です。')
  }

  const settings = object(project.settings, [
    'displayUnit',
    'decimalPlaces',
  ])

  const decimalPlaces = number(settings.decimalPlaces)

  if (
    settings.displayUnit !== 'mm' ||
    !Number.isInteger(decimalPlaces) ||
    decimalPlaces < 0 ||
    decimalPlaces > 6
  ) {
    throw new Error('プロジェクト設定が不正です。')
  }
}
