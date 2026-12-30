import {
  SolveStatus,
  type GcsWrapper,
} from '@salusoft89/planegcs'

import type { SketchDocument } from './sketchDocument'
import { toPlaneGcs } from './sketchConstraintAdapter'
import { validateSketchSolution } from './sketchSolutionValidation'

export type SketchSolveState =
  | 'fully-constrained'
  | 'under-constrained'
  | 'over-constrained'
  | 'conflicting'
  | 'redundant'
  | 'failed'

export type SketchSolveResult = {
  state: SketchSolveState
  accepted: boolean
  solverStatus: SolveStatus
  degreesOfFreedom: number
  conflictingConstraintIds: string[]
  redundantConstraintIds: string[]
  partiallyRedundantConstraintIds: string[]
  solveDuration: number
  totalDuration: number
  validation: ReturnType<typeof validateSketchSolution> | null
  solvedSketch: SketchDocument | null
}

export function solveSketchDocument(
  wrapper: GcsWrapper,
  sketch: SketchDocument,
): SketchSolveResult {
  const start = performance.now()

  const input = toPlaneGcs(sketch)

  wrapper.clear_data()

  try {
    wrapper.push_primitives_and_params(
      input.primitives,
    )

    const solveStart = performance.now()

    const solverStatus = wrapper.solve()

    const solveDuration =
      performance.now() - solveStart

    const degreesOfFreedom = wrapper.gcs.dof()

    const hasConflicts =
      wrapper.has_gcs_conflicting_constraints()

    const hasRedundancy =
      wrapper.has_gcs_redundant_constraints()

    const hasPartialRedundancy =
      wrapper.has_gcs_partially_redundant_constraints()

    function restoreIds(ids: string[]): string[] {
      return ids.map(
        (id) => input.sketchIds.get(id) ?? id,
      )
    }

    const conflictingConstraintIds = hasConflicts
      ? restoreIds(
          wrapper.get_gcs_conflicting_constraints(),
        )
      : []

    const redundantConstraintIds = hasRedundancy
      ? restoreIds(
          wrapper.get_gcs_redundant_constraints(),
        )
      : []

    const partiallyRedundantConstraintIds =
      hasPartialRedundancy
        ? restoreIds(
            wrapper.get_gcs_partially_redundant_constraints(),
          )
        : []

    let state: SketchSolveState = 'failed'

    let solvedSketch: SketchDocument | null = null

    let validation:
      ReturnType<typeof validateSketchSolution> | null =
      null

    if (hasConflicts) {
      state = 'conflicting'
    } else if (hasRedundancy || hasPartialRedundancy) {
      state = 'redundant'
    } else if (degreesOfFreedom < 0) {
      state = 'over-constrained'
    } else if (
      Number.isInteger(degreesOfFreedom) &&
      (
        solverStatus === SolveStatus.Success ||
        solverStatus === SolveStatus.Converged
      )
    ) {
      wrapper.apply_solution()

      const points = sketch.points.map((point) => {
        const solverId = input.solverIds.get(point.id)

        if (solverId === undefined) {
          throw new Error(
            `点のIDを変換できません: ${point.id}`,
          )
        }

        const solved =
          wrapper.sketch_index.get_primitive(solverId)

        if (!solved || solved.type !== 'point') {
          throw new Error(
            `計算結果を取得できません: ${point.id}`,
          )
        }

        return {
          ...point,
          x: solved.x,
          y: solved.y,
        }
      })

      validation = validateSketchSolution(
        sketch,
        points,
      )

      if (validation.passed) {
        state =
          degreesOfFreedom === 0
            ? 'fully-constrained'
            : 'under-constrained'

        solvedSketch = {
          ...sketch,
          points,
        }
      }
    }

    return {
      state,
      accepted: solvedSketch !== null,
      solverStatus,
      degreesOfFreedom,
      conflictingConstraintIds,
      redundantConstraintIds,
      partiallyRedundantConstraintIds,
      solveDuration,
      totalDuration: performance.now() - start,
      validation,
      solvedSketch,
    }
  } finally {
    wrapper.clear_data()
  }
}
