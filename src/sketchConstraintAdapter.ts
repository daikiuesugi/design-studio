import type { SketchPrimitive } from '@salusoft89/planegcs'

import {
  validateSketchDocument,
  type SketchDocument,
} from './sketchDocument'

export function toPlaneGcs(
  sketch: SketchDocument,
) {
  validateSketchDocument(sketch)

  const primitives: SketchPrimitive[] = []

  const solverIds = new Map<string, string>()
  const sketchIds = new Map<string, string>()

  function assignId(sketchId: string): string {
    const solverId = String(solverIds.size + 1)

    solverIds.set(sketchId, solverId)
    sketchIds.set(solverId, sketchId)

    return solverId
  }

  function getId(sketchId: string): string {
    const id = solverIds.get(sketchId)

    if (id === undefined) {
      throw new Error(`変換対象が見つかりません: ${sketchId}`)
    }

    return id
  }

  for (const point of sketch.points) {
    primitives.push({
      id: assignId(point.id),
      type: 'point',
      x: point.x,
      y: point.y,
      fixed: point.fixed,
    })
  }

  for (const line of sketch.lines) {
    primitives.push({
      id: assignId(line.id),
      type: 'line',
      p1_id: getId(line.startPointId),
      p2_id: getId(line.endPointId),
    })
  }

  for (const constraint of sketch.constraints) {
    const id = assignId(constraint.id)

    switch (constraint.kind) {
      case 'coincident':
        primitives.push({
          id,
          type: 'p2p_coincident',
          p1_id: getId(constraint.pointIds[0]),
          p2_id: getId(constraint.pointIds[1]),
          driving: true,
        })
        break

      case 'horizontal':
      case 'vertical':
        primitives.push({
          id,
          type: constraint.kind === 'horizontal'
            ? 'horizontal_l'
            : 'vertical_l',
          l_id: getId(constraint.lineId),
          driving: true,
        })
        break

      case 'parallel':
      case 'perpendicular':
        primitives.push({
          id,
          type: constraint.kind === 'parallel'
            ? 'parallel'
            : 'perpendicular_ll',
          l1_id: getId(constraint.lineIds[0]),
          l2_id: getId(constraint.lineIds[1]),
          driving: true,
        })
        break

      case 'distance':
        primitives.push({
          id,
          type: 'p2p_distance',
          p1_id: getId(constraint.pointIds[0]),
          p2_id: getId(constraint.pointIds[1]),
          distance: constraint.value,
          driving: true,
        })
        break

      case 'distance-x':
      case 'distance-y': {
        const prop = constraint.kind === 'distance-x'
          ? 'x'
          : 'y'

        primitives.push({
          id,
          type: 'difference',
          param1: {
            o_id: getId(constraint.pointIds[0]),
            prop,
          },
          param2: {
            o_id: getId(constraint.pointIds[1]),
            prop,
          },
          difference: constraint.value,
          driving: true,
        })
        break
      }

      case 'coordinate-x':
        primitives.push({
          id,
          type: 'coordinate_x',
          p_id: getId(constraint.pointId),
          x: constraint.value,
          driving: true,
        })
        break

      case 'coordinate-y':
        primitives.push({
          id,
          type: 'coordinate_y',
          p_id: getId(constraint.pointId),
          y: constraint.value,
          driving: true,
        })
        break
    }
  }

  return {
    primitives,
    solverIds,
    sketchIds,
  }
}
