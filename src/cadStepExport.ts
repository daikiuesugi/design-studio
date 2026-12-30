import {
  exportSTEP,
  importSTEP,
  isShape3D,
  type Shape3D,
} from 'replicad'

import {
  withCadExportShape,
  measureExportShape,
  type CadExportKind,
  type CadExportSpec,
  type CadBrepMetrics,
} from './cadExportFixtures'

import {
  validateShape,
  countSolids,
} from './cadOperationTests'

export const MAX_STEP_BYTES = 32 * 1024 * 1024

export type StepShapeMetrics = CadBrepMetrics & {
  valid: boolean
  solidCount: number
}

export type CadStepExportResult = {
  kind: CadExportKind
  spec: CadExportSpec
  filename: string
  buffer: ArrayBuffer
  fileSize: number
  formatPassed: boolean
  mmUnitDeclared: boolean
  original: StepShapeMetrics
  reimported: StepShapeMetrics
  originalPreserved: boolean
  exportDuration: number
  importDuration: number
  passed: boolean
}

function measureStepShape(
  shape: Shape3D,
  spec: CadExportSpec,
): StepShapeMetrics {
  const metrics = measureExportShape(shape, spec)

  const valid = validateShape(shape)
  const solidCount = countSolids(shape)

  return {
    ...metrics,
    valid,
    solidCount,
    passed:
      metrics.passed &&
      valid &&
      solidCount === 1,
  }
}

function inspectStepFile(buffer: ArrayBuffer) {
  const text = new TextDecoder(
    'utf-8',
    { fatal: true },
  ).decode(buffer).trim()

  const formatPassed =
    text.startsWith('ISO-10303-21;') &&
    text.endsWith('END-ISO-10303-21;') &&
    /\bHEADER\s*;/.test(text) &&
    /\bDATA\s*;/.test(text) &&
    /\bFILE_SCHEMA\s*\(/.test(text)

  const mmUnitDeclared =
    /SI_UNIT\s*\(\s*\.MILLI\.\s*,\s*\.METRE\.\s*\)/.test(
      text,
    )

  return {
    formatPassed,
    mmUnitDeclared,
  }
}

export async function exportStepFixture(
  kind: CadExportKind,
): Promise<CadStepExportResult> {
  return withCadExportShape(
    kind,
    async (shape, spec) => {
      const original = measureStepShape(shape, spec)

      if (!original.passed) {
        throw new Error(
          'STEP出力前のB-rep検証に失敗しました。',
        )
      }

      const exportStart = performance.now()

      const blob = exportSTEP(
        [
          {
            shape,
            name: spec.fileStem,
          },
        ],
        {
          unit: 'mm',
          modelUnit: 'mm',
        },
      )

      if (
        blob.size === 0 ||
        blob.size > MAX_STEP_BYTES
      ) {
        throw new Error(
          'STEPファイル容量が不正です。',
        )
      }

      const buffer = await blob.arrayBuffer()

      const exportDuration =
        performance.now() - exportStart

      const inspection = inspectStepFile(buffer)

      if (
        !inspection.formatPassed ||
        !inspection.mmUnitDeclared
      ) {
        throw new Error(
          'STEP形式またはmm単位宣言を確認できません。',
        )
      }

      const importStart = performance.now()

      const imported = await importSTEP(
        new Blob(
          [buffer],
          { type: 'model/step' },
        ),
      )

      const importDuration =
        performance.now() - importStart

      try {
        if (!isShape3D(imported)) {
          throw new Error(
            'STEPから3D形状を復元できません。',
          )
        }

        const reimported =
          measureStepShape(imported, spec)

        const afterExport =
          measureStepShape(shape, spec)

        const originalPreserved =
          afterExport.passed &&
          original.solidCount ===
            afterExport.solidCount &&
          Math.abs(
            original.volume - afterExport.volume,
          ) <= 0.000001 &&
          original.min.every(
            (value, index) =>
              Math.abs(
                value - afterExport.min[index],
              ) <= 0.000001,
          ) &&
          original.max.every(
            (value, index) =>
              Math.abs(
                value - afterExport.max[index],
              ) <= 0.000001,
          )

        return {
          kind,
          spec,
          filename: `${spec.fileStem}.step`,
          buffer,
          fileSize: buffer.byteLength,
          ...inspection,
          original,
          reimported,
          originalPreserved,
          exportDuration,
          importDuration,
          passed:
            original.passed &&
            reimported.passed &&
            inspection.formatPassed &&
            inspection.mmUnitDeclared &&
            originalPreserved,
        }
      } finally {
        imported.delete()
      }
    },
  )
}
