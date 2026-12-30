import {
  withCadExportShape,
  measureExportShape,
  type CadExportKind,
  type CadExportSpec,
  type CadBrepMetrics,
} from './cadExportFixtures'

export const STL_LINEAR_TOLERANCE = 0.01
export const STL_ANGULAR_TOLERANCE = 0.1

export const MAX_STL_BYTES = 32 * 1024 * 1024

export type CadStlExportResult = {
  kind: CadExportKind
  filename: string
  spec: CadExportSpec
  brep: CadBrepMetrics
  buffer: ArrayBuffer
  fileSize: number
  exportDuration: number
  linearTolerance: number
  angularTolerance: number
}

export async function exportStlFixture(
  kind: CadExportKind,
): Promise<CadStlExportResult> {
  return withCadExportShape(
    kind,
    async (shape, spec) => {
      const brep = measureExportShape(
        shape,
        spec,
      )

      if (!brep.passed) {
        throw new Error(
          'CAD形状が出力前の精度検証に合格していません。',
        )
      }

      const start = performance.now()

      const blob = shape.blobSTL({
        binary: true,
        tolerance: STL_LINEAR_TOLERANCE,
        angularTolerance: STL_ANGULAR_TOLERANCE,
      })

      if (
        blob.size < 84 ||
        blob.size > MAX_STL_BYTES
      ) {
        throw new Error(
          'STLファイルの容量が不正です。',
        )
      }

      const buffer = await blob.arrayBuffer()

      return {
        kind,
        filename: `${spec.fileStem}.stl`,
        spec,
        brep,
        buffer,
        fileSize: buffer.byteLength,
        exportDuration: performance.now() - start,
        linearTolerance: STL_LINEAR_TOLERANCE,
        angularTolerance: STL_ANGULAR_TOLERANCE,
      }
    },
  )
}
