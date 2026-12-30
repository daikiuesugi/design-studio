import type { GcsWrapper } from '@salusoft89/planegcs'

import {
  runBasicConstraintTests,
  runDimensionConstraintTests,
  runDiagnosticConstraintTests,
} from './sketchConstraintTests'

export type SketchStressResult = {
  expectedTests: number
  completedTests: number
  passedTests: number
  failedTests: number
  measuredTests: number
  inputProtectionFailures: number
  firstFailure: string | null
  maxPositionError: number | null
  totalDuration: number
  measuredDuration: number
  averageTestDuration: number
  maxSolveDuration: number
  passed: boolean
}

export function runSketchStressTests(
  wrapper: GcsWrapper,
  measuredRounds = 100,
): SketchStressResult {
  const warmupRounds = 5
  const testsPerRound = 14

  const expectedTests =
    (warmupRounds + measuredRounds) * testsPerRound

  let completedTests = 0
  let passedTests = 0
  let failedTests = 0
  let measuredTests = 0

  let inputProtectionFailures = 0
  let firstFailure: string | null = null

  let maxPositionError: number | null = null
  let maxSolveDuration = 0

  const start = performance.now()

  function runRound(
    round: number,
    measured: boolean,
  ) {
    const results = [
      ...runBasicConstraintTests(wrapper),
      ...runDimensionConstraintTests(wrapper),
      ...runDiagnosticConstraintTests(wrapper),
    ]

    if (results.length !== testsPerRound) {
      firstFailure ??=
        `セット ${round}: テスト件数が不正です`
    }

    for (const test of results) {
      completedTests++

      if (measured) {
        measuredTests++
      }

      if (test.passed) {
        passedTests++
      } else {
        failedTests++

        firstFailure ??=
          `セット ${round}: ${test.title} - ${
            test.error ??
            test.result?.state ??
            '判定失敗'
          }`
      }

      if (!test.inputUnchanged) {
        inputProtectionFailures++
      }

      if (test.maxPositionError !== null) {
        maxPositionError = Math.max(
          maxPositionError ?? 0,
          test.maxPositionError,
        )
      }

      if (measured && test.result) {
        maxSolveDuration = Math.max(
          maxSolveDuration,
          test.result.solveDuration,
        )
      }
    }
  }

  for (let round = 1; round <= warmupRounds; round++) {
    runRound(round, false)
  }

  const measuredStart = performance.now()

  for (
    let round = 1;
    round <= measuredRounds;
    round++
  ) {
    runRound(warmupRounds + round, true)
  }

  const measuredDuration =
    performance.now() - measuredStart

  const totalDuration =
    performance.now() - start

  const averageTestDuration =
    measuredTests > 0
      ? measuredDuration / measuredTests
      : 0

  const passed =
    completedTests === expectedTests &&
    passedTests === expectedTests &&
    measuredTests === measuredRounds * testsPerRound &&
    failedTests === 0 &&
    inputProtectionFailures === 0 &&
    firstFailure === null &&
    maxPositionError !== null &&
    maxPositionError <= 0.001

  return {
    expectedTests,
    completedTests,
    passedTests,
    failedTests,
    measuredTests,
    inputProtectionFailures,
    firstFailure,
    maxPositionError,
    totalDuration,
    measuredDuration,
    averageTestDuration,
    maxSolveDuration,
    passed,
  }
}
