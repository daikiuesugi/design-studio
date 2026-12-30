import { exportStlFixture } from './cadStlExport'
import { exportStepFixture } from './cadStepExport'
import { validateBinaryStl } from './stlValidation'
import { runStlValidationTests } from './stlValidationTests'
import { runCadStressTest } from './cadStressTest'
import { createCadMemoryTracker } from './cadMemoryMetrics'

import initOpenCascade from 'replicad-opencascadejs'
import { createCadMesh, type CadMeshData } from './cadMesh'
import {
  testUnion,
  testCut,
  testFillet,
  testFailureRecovery,
} from './cadOperationTests'
import wasmUrl from 'replicad-opencascadejs/wasm?url'
import {
  setOC,
  makeBox,
  makeCylinder,
  measureVolume,
} from 'replicad'

const worker = self as unknown as {
 postMessage: (
  message: object,
  transfer?: ArrayBuffer[],
) => void
  onmessage: ((event: MessageEvent<{ type: string }>) => void) | null
}

let initialization: Promise<number> | null = null

let memoryTracker: ReturnType<
  typeof createCadMemoryTracker
> | null = null

function initializeKernel(): Promise<number> {
  if (!initialization) {
    initialization = (async () => {
      const start = performance.now()

      const oc = await initOpenCascade({
        locateFile: () => wasmUrl,
      })

      setOC(oc)

      memoryTracker = createCadMemoryTracker(
        oc.wasmMemory,
      )

      return performance.now() - start
    })().catch((error) => {
      initialization = null
      memoryTracker = null
      throw error
    })
  }

  return initialization
}

function testShape(kind: 'box' | 'cylinder') {
  const radius = 15

  const width = kind === 'box' ? 40 : radius * 2
  const depth = 30
  const height = kind === 'box' ? 20 : 40

  const expectedVolume =
    kind === 'box'
      ? width * depth * height
      : Math.PI * radius ** 2 * height

  const start = performance.now()

  const shape =
    kind === 'box'
      ? makeBox([0, 0, 0], [width, depth, height])
      : makeCylinder(radius, height)

  const duration = performance.now() - start

  try {
    const volume = measureVolume(shape)
    const boundingBox = shape.boundingBox

    try {
      const [min, max] = boundingBox.bounds

      const actualWidth = max[0] - min[0]
      const actualDepth = max[1] - min[1]
      const actualHeight = max[2] - min[2]

      const volumeError = Math.abs(
        volume - expectedVolume,
      )

      const dimensionTolerance = 0.001
      const volumeTolerance = 0.01

      const dimensionsPassed =
        Math.abs(actualWidth - width) <= dimensionTolerance &&
        Math.abs(actualDepth - depth) <= dimensionTolerance &&
        Math.abs(actualHeight - height) <= dimensionTolerance

      const volumePassed =
        volumeError <= volumeTolerance

      return {
        type:
          kind === 'box'
            ? 'box-result'
            : 'cylinder-result',
        success: true,
        width: actualWidth,
        depth: actualDepth,
        height: actualHeight,
        volume,
        expectedVolume,
        volumeError,
        duration,
        dimensionsPassed,
        volumePassed,
        passed: dimensionsPassed && volumePassed,
        mesh:
  dimensionsPassed && volumePassed
    ? createCadMesh(shape, volume)
    : undefined,
      }
    } finally {
      boundingBox.delete()
    }
  } finally {
    shape.delete()
  }
}
function postResult(
  result: object,
  transfer: ArrayBuffer[] = [],
) {
  worker.postMessage(
    {
      ...result,
      memory: memoryTracker?.sample() ?? null,
    },
    transfer,
  )
}

function postMeshResult(
  result: object & { mesh?: CadMeshData },
) {
  const mesh = result.mesh

  const transfer = mesh
    ? [
        mesh.positions.buffer,
        mesh.normals.buffer,
        mesh.indices.buffer,
        mesh.edges.buffer,
      ]
    : []

  postResult(result, transfer)
}
worker.onmessage = (event) => {
  const type = event.data.type

  // 技術検証専用の異常発生処理
  if (type === 'worker-error-test') {
    throw new Error('検証用Worker実行エラー')
  }

  if (type === 'timeout-test') {
    return
  }

  void (async () => {
    try {
      const duration = await initializeKernel()

      if (type === 'initialize') {
        postResult({
          type: 'initialized',
          success: true,
          duration,
        })
      } else if (type === 'box') {
        postMeshResult(testShape('box'))
      } else if (type === 'cylinder') {
  postMeshResult(testShape('cylinder'))
} else if (type === 'union') {
  postMeshResult(testUnion())
} else if (type === 'cut') {
  postMeshResult(testCut())
} else if (type === 'fillet') {
  postMeshResult(testFillet())
} else if (
  type === 'stl-cube' ||
  type === 'stl-hole-plate'
) {
  const kind =
    type === 'stl-cube'
      ? 'cube'
      : 'hole-plate'

  const result = await exportStlFixture(kind)

  const validationStart = performance.now()

  const validation = validateBinaryStl(
    result.buffer,
    result.spec,
  )

  const validationDuration =
    performance.now() - validationStart

  const negativeTests =
    kind === 'cube' && validation.passed
      ? runStlValidationTests(
          result.buffer,
          result.spec,
        )
      : null

  postResult(
    {
      type: 'stl-result',
      success: true,
      ...result,
      validation,
      validationDuration,
      negativeTests,
      passed:
        result.brep.passed &&
        validation.passed &&
        (kind !== 'cube' ||
          negativeTests?.passed === true),
    },
    [result.buffer],
  )
} else if (
  type === 'step-cube' ||
  type === 'step-hole-plate'
) {
  const kind =
    type === 'step-cube'
      ? 'cube'
      : 'hole-plate'

  const result = await exportStepFixture(kind)

  postResult(
    {
      type: 'step-result',
      success: true,
      ...result,
    },
    [result.buffer],
  )
} else if (type === 'stress' || type === 'stress-long') {
  const tracker = memoryTracker

  if (!tracker) {
    throw new Error('メモリ計測機能が未初期化です')
  }

  const result = runCadStressTest(
    [
      { name: '直方体', run: () => testShape('box') },
      { name: '円柱', run: () => testShape('cylinder') },
      { name: '結合', run: testUnion },
      { name: '切削', run: testCut },
      { name: 'フィレット', run: testFillet },
    ],
    tracker.sample,
    (progress) => {
      worker.postMessage({
        type: 'stress-progress',
        success: true,
        ...progress,
      })
    },
    type === 'stress-long' ? 1000 : 100,
  )

  postResult({
    type: 'stress-result',
    success: true,
    ...result,
  })
} else if (type === 'failure') {
  postResult(testFailureRecovery())
}
    } catch (error: unknown) {
      postResult({
        type: 'error',
        success: false,
        request: type,
        message:
          error instanceof Error
            ? error.message
            : String(error),
      })
    }
  })()
}
