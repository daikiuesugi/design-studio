import type {
  SketchDocument,
  SketchPoint,
} from './sketchDocument'

export function validateSketchSolution(
  sketch: SketchDocument,
  points: SketchPoint[],
) {
  const linearTolerance = 0.001
  const angularTolerance = 0.000001

  const pointMap = new Map(
    points.map((point) => [point.id, point]),
  )

  const lineMap = new Map(
    sketch.lines.map((line) => [line.id, line]),
  )

  let maxLinearError = 0
  let maxAngularError = 0

  const failedConstraintIds: string[] = []
  const failedFixedPointIds: string[] = []
  const degenerateLineIds: string[] = []

  function getPoint(id: string): SketchPoint {
    const point = pointMap.get(id)

    if (!point) {
      throw new Error(`計算結果に点がありません: ${id}`)
    }

    return point
  }

  function pointVector(
    firstId: string,
    secondId: string,
  ): [number, number] {
    const first = getPoint(firstId)
    const second = getPoint(secondId)

    return [
      second.x - first.x,
      second.y - first.y,
    ]
  }

  function lineVector(id: string): [number, number] {
    const line = lineMap.get(id)

    if (!line) {
      throw new Error(`直線がありません: ${id}`)
    }

    return pointVector(
      line.startPointId,
      line.endPointId,
    )
  }

  for (const point of sketch.points) {
    const solved = getPoint(point.id)

    if (
      !Number.isFinite(solved.x) ||
      !Number.isFinite(solved.y)
    ) {
      maxLinearError = Infinity
    }

    if (point.fixed) {
      const error = Math.hypot(
        solved.x - point.x,
        solved.y - point.y,
      )

      maxLinearError = Math.max(
        maxLinearError,
        error,
      )

      if (
        !Number.isFinite(error) ||
        error > linearTolerance
      ) {
        failedFixedPointIds.push(point.id)
      }
    }
  }

  for (const line of sketch.lines) {
    const [dx, dy] = lineVector(line.id)
    const length = Math.hypot(dx, dy)

    if (
      !Number.isFinite(length) ||
      length <= 0.000000001
    ) {
      degenerateLineIds.push(line.id)
    }
  }

  for (const constraint of sketch.constraints) {
    let error = 0
    let angular = false

    switch (constraint.kind) {
      case 'coincident': {
        const [dx, dy] = pointVector(
          ...constraint.pointIds,
        )

        error = Math.hypot(dx, dy)
        break
      }

      case 'horizontal':
        error = Math.abs(
          lineVector(constraint.lineId)[1],
        )
        break

      case 'vertical':
        error = Math.abs(
          lineVector(constraint.lineId)[0],
        )
        break

      case 'parallel':
      case 'perpendicular': {
        const [ax, ay] = lineVector(
          constraint.lineIds[0],
        )

        const [bx, by] = lineVector(
          constraint.lineIds[1],
        )

        const scale =
          Math.hypot(ax, ay) * Math.hypot(bx, by)

        angular = true

        error = scale > 0
          ? Math.abs(
              (
                constraint.kind === 'parallel'
                  ? ax * by - ay * bx
                  : ax * bx + ay * by
              ) / scale,
            )
          : Infinity

        break
      }

      case 'distance':
      case 'distance-x':
      case 'distance-y': {
        const [dx, dy] = pointVector(
          ...constraint.pointIds,
        )

        const value = constraint.kind === 'distance'
          ? Math.hypot(dx, dy)
          : constraint.kind === 'distance-x'
            ? dx
            : dy

        error = Math.abs(value - constraint.value)
        break
      }

      case 'coordinate-x':
        error = Math.abs(
          getPoint(constraint.pointId).x -
          constraint.value,
        )
        break

      case 'coordinate-y':
        error = Math.abs(
          getPoint(constraint.pointId).y -
          constraint.value,
        )
        break
    }

    const tolerance = angular
      ? angularTolerance
      : linearTolerance

    if (angular) {
      maxAngularError = Math.max(
        maxAngularError,
        error,
      )
    } else {
      maxLinearError = Math.max(
        maxLinearError,
        error,
      )
    }

    if (
      !Number.isFinite(error) ||
      error > tolerance
    ) {
      failedConstraintIds.push(constraint.id)
    }
  }

  return {
    maxLinearError,
    maxAngularError,
    failedConstraintIds,
    failedFixedPointIds,
    degenerateLineIds,
    passed:
      Number.isFinite(maxLinearError) &&
      Number.isFinite(maxAngularError) &&
      maxLinearError <= linearTolerance &&
      maxAngularError <= angularTolerance &&
      failedConstraintIds.length === 0 &&
      failedFixedPointIds.length === 0 &&
      degenerateLineIds.length === 0,
  }
}

export type SketchSolutionValidation = ReturnType<
  typeof validateSketchSolution
>
