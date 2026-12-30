import type { CadMeshData } from './cadMesh'
import type { CadMemorySnapshot } from './cadMemoryMetrics'

type StressOperation = {
  name: string
  run: () => {
    passed: boolean
    mesh?: CadMeshData
  }
}

export type CadStressProgress = {
  completedOperations: number
  plannedOperations: number
  memory: CadMemorySnapshot
}

export function runCadStressTest(
  operations: StressOperation[],
  sampleMemory: () => CadMemorySnapshot,
  onProgress: (progress: CadStressProgress) => void,
  measuredRounds = 100,
) {
  const warmupRounds = 5
  const totalRounds = warmupRounds + measuredRounds

  const plannedOperations =
    totalRounds * operations.length

  const memoryLimitBytes = 512 * 1024 ** 2

  let memory = sampleMemory()

  const startCapacityBytes = memory.capacityBytes
  const start = performance.now()

  let afterWarmupBytes: number | null = null
  let completedOperations = 0
  let failedOperations = 0
  let measuredOperations = 0
  let totalOperationDuration = 0
  let maxOperationDuration = 0
  let firstFailure: string | null = null

  outer: for (
    let round = 0;
    round < totalRounds;
    round++
  ) {
    for (const operation of operations) {
      if (memory.capacityBytes > memoryLimitBytes) {
        break outer
      }

      const operationStart = performance.now()

      const result = operation.run()

      const duration =
        performance.now() - operationStart

      completedOperations++

      if (
        !result.passed ||
        result.mesh?.accuracy.passed !== true
      ) {
        failedOperations++

        if (firstFailure === null) {
          firstFailure = operation.name
        }
      }

      if (round >= warmupRounds) {
        measuredOperations++
        totalOperationDuration += duration

        maxOperationDuration = Math.max(
          maxOperationDuration,
          duration,
        )
      }

      memory = sampleMemory()
    }

    if (round + 1 === warmupRounds) {
      afterWarmupBytes = memory.capacityBytes
    }

    if (
      (round + 1) % 5 === 0 ||
      round + 1 === totalRounds
    ) {
      onProgress({
        completedOperations,
        plannedOperations,
        memory,
      })
    }
  }

  const memoryLimitExceeded =
    memory.capacityBytes > memoryLimitBytes

  return {
    warmupRounds,
    measuredRounds,
    plannedOperations,
    completedOperations,
    failedOperations,
    firstFailure,
    startCapacityBytes,
    afterWarmupBytes,
    endCapacityBytes: memory.capacityBytes,
    peakCapacityBytes: memory.peakCapacityBytes,
    memoryLimitExceeded,
    duration: performance.now() - start,
    averageOperationDuration:
      measuredOperations > 0
        ? totalOperationDuration / measuredOperations
        : 0,
    maxOperationDuration,
    passed:
      completedOperations === plannedOperations &&
      failedOperations === 0 &&
      !memoryLimitExceeded,
  }
}

export type CadStressResult = ReturnType<
  typeof runCadStressTest
>
