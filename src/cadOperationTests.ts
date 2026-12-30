import { createCadMesh } from './cadMesh'

import {
  getOC,
  makeBox,
  makeCylinder,
  measureVolume,
  type Shape3D,
} from 'replicad'

export function validateShape(shape: Shape3D) {
  const oc = getOC()

  const analyzer = new oc.BRepCheck_Analyzer(
    shape.wrapped,
    true,
    false,
    true,
  )

  try {
    return analyzer.IsValid()
  } finally {
    analyzer.delete()
  }
}

export function countSolids(shape: Shape3D) {
  const solids = shape.solids

  try {
    return solids.length
  } finally {
    solids.forEach((solid) => solid.delete())
  }
}

function checkOperationResult(
  shape: Shape3D,
  expectedVolume: number,
  duration: number,
) {
  const volume = measureVolume(shape)

  const volumeError = Math.abs(
    volume - expectedVolume,
  )

  const valid = validateShape(shape)
  const solidCount = countSolids(shape)

  const volumePassed =
    Number.isFinite(volume) &&
    volumeError <= 0.01

  const solidCountPassed = solidCount === 1

  const performancePassed = duration <= 3000

  return {
    volume,
    expectedVolume,
    volumeError,
    duration,
    valid,
    solidCount,
    volumePassed,
    solidCountPassed,
    performancePassed,
    passed:
      valid &&
      volumePassed &&
      solidCountPassed &&
      performancePassed,
  }
}

export function testUnion() {
  const expectedVolume = 12000

  const boxA = makeBox(
    [0, 0, 0],
    [20, 20, 20],
  )

  try {
    const boxB = makeBox(
      [10, 0, 0],
      [30, 20, 20],
    )

    try {
      const start = performance.now()

      const result = boxA.fuse(boxB)

      const duration = performance.now() - start

      try {
        return {
          type: 'union-result',
          success: true,
          ...checkOperationResultWithMesh(
            result,
            expectedVolume,
            duration,
          ),
        }
      } finally {
        result.delete()
      }
    } finally {
      boxB.delete()
    }
  } finally {
    boxA.delete()
  }
}
export function testCut() {
  const width = 40
  const depth = 40
  const height = 20
  const radius = 5

  const baseVolume = width * depth * height

  const removedVolume =
    Math.PI * radius ** 2 * height

  const expectedVolume =
    baseVolume - removedVolume

  const base = makeBox(
    [0, 0, 0],
    [width, depth, height],
  )

  try {
    const tool = makeCylinder(
      radius,
      height + 10,
      [width / 2, depth / 2, -5],
      [0, 0, 1],
    )

    try {
      const start = performance.now()

      const result = base.cut(tool)

      const duration = performance.now() - start

      try {
        return {
          type: 'cut-result',
          success: true,
          ...checkOperationResultWithMesh(
            result,
            expectedVolume,
            duration,
          ),
        }
      } finally {
        result.delete()
      }
    } finally {
      tool.delete()
    }
  } finally {
    base.delete()
  }
}

export function testFillet() {
  const size = 20
  const radius = 2

  const innerSize = size - 2 * radius

  const coreVolume = innerSize ** 3

  const faceVolume =
    6 * innerSize ** 2 * radius

  const edgeVolume =
    3 * Math.PI * radius ** 2 * innerSize

  const cornerVolume =
    (4 / 3) * Math.PI * radius ** 3

  const expectedVolume =
    coreVolume +
    faceVolume +
    edgeVolume +
    cornerVolume

  const base = makeBox(
    [0, 0, 0],
    [size, size, size],
  )

  try {
    const start = performance.now()

    const result = base.fillet(radius)

    const duration = performance.now() - start

    try {
      return {
        type: 'fillet-result',
        success: true,
        ...checkOperationResultWithMesh(
          result,
          expectedVolume,
          duration,
        ),
      }
    } finally {
      result.delete()
    }
  } finally {
    base.delete()
  }
}

export function testFailureRecovery() {
  const base = makeBox(
    [0, 0, 0],
    [20, 20, 20],
  )

  let invalidFilletRejected: boolean
let emptyCutRejected: boolean
let filletMessage: string
let cutMessage: string

  try {
    // 異常系1：過大なフィレット半径
    try {
      const invalidResult = base.fillet(15)

      try {
        invalidFilletRejected =
          countSolids(invalidResult) !== 1 ||
          !validateShape(invalidResult)

        filletMessage = invalidFilletRejected
          ? '無効な加工結果を拒否'
          : '異常な半径の加工結果が返されました'
      } finally {
        invalidResult.delete()
      }
    } catch (error) {
      invalidFilletRejected = true
      filletMessage = String(error)
    }

    // 異常系2：立体全体を切削
    const tool = makeBox(
      [-5, -5, -5],
      [25, 25, 25],
    )

    try {
      try {
        const emptyResult = base.cut(tool)

        try {
          emptyCutRejected =
            countSolids(emptyResult) !== 1 ||
            !validateShape(emptyResult)

          cutMessage = emptyCutRejected
            ? '有効なソリッドを持たない結果を拒否'
            : '切削結果が有効なソリッドとして残りました'
        } finally {
          emptyResult.delete()
        }
      } catch (error) {
        emptyCutRejected = true
        cutMessage = String(error)
      }
    } finally {
      tool.delete()
    }

    // 元の形状が維持されているか確認
    const originalVolume = measureVolume(base)

    const originalValid =
      validateShape(base) &&
      countSolids(base) === 1

    const originalPreserved =
      originalValid &&
      Math.abs(originalVolume - 8000) <= 0.01

    // 異常処理後の正常な演算
    const start = performance.now()

    const recovery = base.fillet(2)

    const duration = performance.now() - start

    const expectedVolume =
      4096 +
      3072 +
      192 * Math.PI +
      (32 / 3) * Math.PI

    try {
      const recoveryResult = checkOperationResult(
        recovery,
        expectedVolume,
        duration,
      )

      return {
        type: 'failure-result',
        success: true,
        invalidFilletRejected,
        emptyCutRejected,
        filletMessage,
        cutMessage,
        originalVolume,
        originalValid,
        originalPreserved,
        recoveryPassed: recoveryResult.passed,
        recoveryVolume: recoveryResult.volume,
        recoveryDuration: recoveryResult.duration,
        passed:
          invalidFilletRejected &&
          emptyCutRejected &&
          originalPreserved &&
          recoveryResult.passed,
      }
    } finally {
      recovery.delete()
    }
  } finally {
    base.delete()
  }
}

function checkOperationResultWithMesh(
  shape: Shape3D,
  expectedVolume: number,
  duration: number,
) {
  const result = checkOperationResult(
    shape,
    expectedVolume,
    duration,
  )

  return {
    ...result,
    mesh: result.passed
      ? createCadMesh(shape, result.volume)
      : undefined,
  }
}
