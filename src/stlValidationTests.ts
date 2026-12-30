import type { CadExportSpec } from './cadExportFixtures'
import { validateBinaryStl } from './stlValidation'

export type StlValidationTestReport = {
  tests: {
    name: string
    passed: boolean
    detail: string
  }[]
  originalPreserved: boolean
  duration: number
  passed: boolean
}

export function runStlValidationTests(
  buffer: ArrayBuffer,
  spec: CadExportSpec,
): StlValidationTestReport {
  const start = performance.now()
  const original = new Uint8Array(buffer.slice(0))

  const tests: StlValidationTestReport['tests'] = []

  function test(name: string, check: () => boolean) {
    try {
      const passed = check()

      tests.push({
        name,
        passed,
        detail: passed
          ? '期待結果と一致'
          : '期待結果と不一致',
      })
    } catch (error) {
      tests.push({
        name,
        passed: false,
        detail:
          error instanceof Error
            ? error.message
            : String(error),
      })
    }
  }

  function rejected(candidate: ArrayBuffer): boolean {
    try {
      return !validateBinaryStl(candidate, spec).passed
    } catch {
      return true
    }
  }

  test('正常なSTLの受理', () =>
    validateBinaryStl(buffer, spec).passed,
  )

  test('ファイル末尾の欠損', () =>
    rejected(buffer.slice(0, buffer.byteLength - 1)),
  )

  test('三角形数の不整合', () => {
    const candidate = buffer.slice(0)
    const view = new DataView(candidate)

    view.setUint32(
      80,
      view.getUint32(80, true) + 1,
      true,
    )

    return rejected(candidate)
  })

  test('不正な座標値（NaN）', () => {
    const candidate = buffer.slice(0)

    new DataView(candidate).setFloat32(96, NaN, true)

    return rejected(candidate)
  })

  test('三角形欠落による開いた形状', () => {
    const candidate = buffer.slice(
      0,
      buffer.byteLength - 50,
    )

    const view = new DataView(candidate)

    view.setUint32(
      80,
      view.getUint32(80, true) - 1,
      true,
    )

    const result = validateBinaryStl(candidate, spec)

    return (
      !result.passed &&
      !result.closed &&
      result.boundaryEdges > 0
    )
  })

  test('三角形の向きの反転', () => {
    const candidate = buffer.slice(0)
    const bytes = new Uint8Array(candidate)

    const first = bytes.slice(96, 108)

    bytes.copyWithin(96, 108, 120)
    bytes.set(first, 108)

    const result = validateBinaryStl(candidate, spec)

    return (
      !result.passed &&
      result.inconsistentWindingEdges > 0
    )
  })

  test('退化三角形の検出', () => {
    const candidate = buffer.slice(0)

    new Uint8Array(candidate).copyWithin(
      108,
      96,
      108,
    )

    const result = validateBinaryStl(candidate, spec)

    return (
      !result.passed &&
      result.degenerateTriangles > 0
    )
  })

  test('不正な法線の検出', () => {
    const candidate = buffer.slice(0)
    const view = new DataView(candidate)

    view.setFloat32(84, 0, true)
    view.setFloat32(88, 0, true)
    view.setFloat32(92, 0, true)

    const result = validateBinaryStl(candidate, spec)

    return (
      !result.passed &&
      result.invalidNormals > 0
    )
  })

  const current = new Uint8Array(buffer)

  const originalPreserved =
    current.length === original.length &&
    original.every(
      (value, index) => value === current[index],
    )

  return {
    tests,
    originalPreserved,
    duration: performance.now() - start,
    passed:
      originalPreserved &&
      tests.every((result) => result.passed),
  }
}
