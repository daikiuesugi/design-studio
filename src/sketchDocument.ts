export type SketchPoint = {
  id: string
  x: number
  y: number
  fixed: boolean
}

export type SketchLine = {
  id: string
  startPointId: string
  endPointId: string
}

export type SketchConstraint =
  | {
      id: string
      kind: 'coincident'
      pointIds: [string, string]
    }
  | {
      id: string
      kind: 'horizontal' | 'vertical'
      lineId: string
    }
  | {
      id: string
      kind: 'parallel' | 'perpendicular'
      lineIds: [string, string]
    }
  | {
      id: string
      kind: 'distance' | 'distance-x' | 'distance-y'
      pointIds: [string, string]
      value: number
    }
  | {
      id: string
      kind: 'coordinate-x' | 'coordinate-y'
      pointId: string
      value: number
    }

export type SketchDocument = {
  schemaVersion: 1
  units: 'mm'
  points: SketchPoint[]
  lines: SketchLine[]
  constraints: SketchConstraint[]
}

export function validateSketchDocument(
  sketch: SketchDocument,
): void {
  const ids = new Set<string>()
  const pointIds = new Set<string>()
  const lineIds = new Set<string>()

  function registerId(id: string) {
    if (!id.trim() || ids.has(id)) {
      throw new Error(`無効または重複したID: ${id}`)
    }

    ids.add(id)
  }

  function requirePoint(id: string) {
    if (!pointIds.has(id)) {
      throw new Error(`存在しない点: ${id}`)
    }
  }

  function requireLine(id: string) {
    if (!lineIds.has(id)) {
      throw new Error(`存在しない直線: ${id}`)
    }
  }

  for (const point of sketch.points) {
    registerId(point.id)

    if (
      !Number.isFinite(point.x) ||
      !Number.isFinite(point.y)
    ) {
      throw new Error(`点の座標が不正です: ${point.id}`)
    }

    pointIds.add(point.id)
  }

  for (const line of sketch.lines) {
    registerId(line.id)

    requirePoint(line.startPointId)
    requirePoint(line.endPointId)

    if (line.startPointId === line.endPointId) {
      throw new Error(`直線の点が同一です: ${line.id}`)
    }

    lineIds.add(line.id)
  }

  for (const constraint of sketch.constraints) {
    registerId(constraint.id)

    switch (constraint.kind) {
      case 'coincident':
      case 'distance':
      case 'distance-x':
      case 'distance-y':
        requirePoint(constraint.pointIds[0])
        requirePoint(constraint.pointIds[1])
        break

      case 'horizontal':
      case 'vertical':
        requireLine(constraint.lineId)
        break

      case 'parallel':
      case 'perpendicular':
        requireLine(constraint.lineIds[0])
        requireLine(constraint.lineIds[1])
        break

      case 'coordinate-x':
      case 'coordinate-y':
        requirePoint(constraint.pointId)
        break
    }

    if (
      'value' in constraint &&
      !Number.isFinite(constraint.value)
    ) {
      throw new Error(`拘束寸法が不正です: ${constraint.id}`)
    }

    if (
      constraint.kind === 'distance' &&
      constraint.value <= 0
    ) {
      throw new Error(`距離は正の値が必要です: ${constraint.id}`)
    }
  }
}
