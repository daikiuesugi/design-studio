
import initOpenCascade from 'replicad-opencascadejs'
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
  postMessage: (message: object) => void
  onmessage: ((event: MessageEvent<{ type: string }>) => void) | null
}

let initialization: Promise<number> | null = null

function initializeKernel(): Promise<number> {
  if (!initialization) {
    initialization = (async () => {
      const start = performance.now()

      const oc = await initOpenCascade({
        locateFile: () => wasmUrl,
      })

      setOC(oc)

      return performance.now() - start
    })().catch((error) => {
      initialization = null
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
      }
    } finally {
      boundingBox.delete()
    }
  } finally {
    shape.delete()
  }
}

worker.onmessage = (event) => {
  const type = event.data.type

  void (async () => {
    try {
      const duration = await initializeKernel()

      if (type === 'initialize') {
        worker.postMessage({
          type: 'initialized',
          success: true,
          duration,
        })
      } else if (type === 'box') {
        worker.postMessage(testShape('box'))
      } else if (type === 'cylinder') {
  worker.postMessage(testShape('cylinder'))
} else if (type === 'union') {
  worker.postMessage(testUnion())
} else if (type === 'cut') {
  worker.postMessage(testCut())
} else if (type === 'fillet') {
  worker.postMessage(testFillet())
} else if (type === 'failure') {
  worker.postMessage(testFailureRecovery())
}
    } catch (error: unknown) {
      worker.postMessage({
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
