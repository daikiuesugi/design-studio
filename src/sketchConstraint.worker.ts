import {
  make_gcs_wrapper,
  type GcsWrapper,
} from '@salusoft89/planegcs'

import wasmUrl from '@salusoft89/planegcs/dist/planegcs_dist/planegcs.wasm?url'

import {
  runBasicConstraintTests,
  runDimensionConstraintTests,
  runDiagnosticConstraintTests,
} from './sketchConstraintTests'

import { runSketchStressTests } from './sketchStressTest'

const worker = self as unknown as {
  postMessage: (message: object) => void
  onmessage:
    | ((event: MessageEvent<{ type: string }>) => void)
    | null
}

type InitializedSolver = {
  wrapper: GcsWrapper
  duration: number
}

let initialization: Promise<InitializedSolver> | null = null

function initializeSolver(): Promise<InitializedSolver> {
  if (!initialization) {
    const start = performance.now()

    initialization = make_gcs_wrapper(wasmUrl)
      .then((wrapper) => ({
        wrapper,
        duration: performance.now() - start,
      }))
      .catch((error: unknown) => {
        initialization = null
        throw error
      })
  }

  return initialization
}

worker.onmessage = (event) => {
  if (event.data.type === 'worker-error') {
    throw new Error('検証用拘束Worker実行エラー')
  }

  if (event.data.type === 'timeout-test') {
    return
  }

  void (async () => {
    const type = event.data.type

    try {
      const { wrapper, duration } =
        await initializeSolver()

      if (type === 'initialize') {
        worker.postMessage({
          type: 'initialized',
          success: true,
          duration,
        })
      } else if (
        type === 'basic-tests' ||
        type === 'dimension-tests' ||
        type === 'diagnostic-tests'
      ) {
        const start = performance.now()

        const results =
          type === 'basic-tests'
            ? runBasicConstraintTests(wrapper)
            : type === 'dimension-tests'
              ? runDimensionConstraintTests(wrapper)
              : runDiagnosticConstraintTests(wrapper)

        worker.postMessage({
          type: `${type}-result`,
          success: true,
          results,
          duration: performance.now() - start,
        })
      } else if (
        type === 'stress-test' ||
        type === 'long-stress-test'
      ) {
        const result = runSketchStressTests(
          wrapper,
          type === 'long-stress-test' ? 5000 : 100,
        )

        worker.postMessage({
          type: 'stress-test-result',
          success: true,
          result,
        })
      } else {
        throw new Error(
          '未対応の拘束計算リクエストです',
        )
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
