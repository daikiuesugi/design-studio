import type {
  CadStressProgress,
  CadStressResult,
} from './cadStressTest'
import type { CadMemorySnapshot } from './cadMemoryMetrics'

import { useEffect, useRef, useState } from 'react'
import type { CadMeshData } from './cadMesh'
import type { CadStlExportResult } from './cadStlExport'
import type { CadStepExportResult } from './cadStepExport'
import type { StlValidationResult } from './stlValidation'
import type { StlValidationTestReport } from './stlValidationTests'

type TestKind =
  | 'box'
  | 'cylinder'
  | 'union'
  | 'cut'
  | 'fillet'
  | 'failure' | 'stress' | 'stress-long'
  | 'worker-error-test'
  | 'timeout-test'
  | 'stl-cube'
  | 'stl-hole-plate'
  | 'step-cube'
  | 'step-hole-plate'
type Status =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'error'
  | 'cancelled'
  | `testing-${TestKind}`

type KernelMessage =
  | {
      type: 'initialized'
      success: true
      duration: number
    }
  | {
      type: 'box-result' | 'cylinder-result'
      success: true
      width: number
      depth: number
      height: number
      volume: number
      expectedVolume: number
      volumeError: number
      duration: number
      dimensionsPassed: boolean
      volumePassed: boolean
      passed: boolean
      mesh?: CadMeshData
    }
  | {
      type: 'union-result' | 'cut-result' | 'fillet-result'
      mesh?: CadMeshData
      success: true
      volume: number
      expectedVolume: number
      volumeError: number
      duration: number
      valid: boolean
      solidCount: number
      volumePassed: boolean
      solidCountPassed: boolean
      performancePassed: boolean
      passed: boolean
    }
     | {
      type: 'failure-result'
      success: true
      invalidFilletRejected: boolean
      emptyCutRejected: boolean
      filletMessage: string
      cutMessage: string
      originalVolume: number
      originalValid: boolean
      originalPreserved: boolean
      recoveryPassed: boolean
      recoveryVolume: number
      recoveryDuration: number
      passed: boolean
    }
  | ({
      type: 'step-result'
      success: true
    } & CadStepExportResult)
  | ({
      type: 'stl-result'
      success: true
      validation: StlValidationResult
      validationDuration: number
      negativeTests: StlValidationTestReport | null
      passed: boolean
    } & CadStlExportResult)
  | ({
      type: 'stress-progress'
      success: true
    } & CadStressProgress)
  | ({
      type: 'stress-result'
      success: true
    } & CadStressResult)
  | {
      type: 'error'
      success: false
      message: string
    }

type ExportDownload = {
  filename: string
  buffer: ArrayBuffer
  mimeType: string
}

type TestResult = {
  lines: string[]
  passed: boolean | null
  download?: ExportDownload
}

function downloadExportFile(file: ExportDownload) {
  const blob = new Blob(
    [file.buffer],
    { type: file.mimeType },
  )

  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')

  anchor.href = url
  anchor.download = file.filename

  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()

  window.setTimeout(
    () => URL.revokeObjectURL(url),
    30000,
  )
}

const buttonStyle = {
  padding: '12px 24px',
  background: '#2563eb',
  color: '#ffffff',
  border: 'none',
  borderRadius: '8px',
  cursor: 'pointer',
}

const shapeTests = [
  {
    kind: 'box' as const,
    title: '直方体生成テスト',
    description: '幅40mm × 奥行30mm × 高さ20mm',
    button: '直方体を生成する',
  },
  {
    kind: 'cylinder' as const,
    title: '円柱生成テスト',
    description: '半径15mm × 高さ40mm',
    button: '円柱を生成する',
  },
    {
    kind: 'union' as const,
    title: '結合演算テスト（Union）',
    description: '20mm角の立方体2個を10mm重ねて結合',
    button: '結合演算を実行する',
  },
  {
    kind: 'cut' as const,
    title: '切削演算テスト（Cut）',
    description: '40 × 40 × 20mmの直方体に直径10mmの貫通穴を作成',
    button: '切削演算を実行する',
  },
    {
    kind: 'fillet' as const,
    title: 'フィレット演算テスト（Fillet）',
    description: '20mm角の立方体の全12辺を半径2mmで丸める',
    button: 'フィレット演算を実行する',
  },
  {
    kind: 'failure' as const,
    title: '異常系・復旧テスト',
    description: '異常な加工結果の拒否・元の形状の維持・再演算を検証',
    button: '異常系テストを実行する',
  },
  {
    kind: 'stl-cube' as const,
    title: 'STL出力テスト：20mm立方体',
    description: '20 × 20 × 20mmの立方体を出力し、寸法・体積・閉じた形状を検証',
    button: '立方体のSTLを生成する',
  },
  {
    kind: 'stl-hole-plate' as const,
    title: 'STL出力テスト：穴付き板',
    description: '40 × 30 × 8mmの板と直径10mmの貫通穴を検証',
    button: '穴付き板のSTLを生成する',
  },
  {
    kind: 'step-cube' as const,
    title: 'STEP出力・再読込テスト：20mm立方体',
    description: 'STEPファイルによる正確な3D形状の復元を検証',
    button: '立方体のSTEPを生成する',
  },
  {
    kind: 'step-hole-plate' as const,
    title: 'STEP出力・再読込テスト：穴付き板',
    description: '貫通穴を持つ曲面形状の出力・復元を検証',
    button: '穴付き板のSTEPを生成する',
  },
  {
    kind: 'stress' as const,
    title: '連続演算・メモリ負荷テスト',
    description: '5種類のCAD演算を合計525回実行',
    button: '連続演算テストを開始する',
  },
  {
    kind: 'stress-long' as const,
    title: '長時間連続演算テスト',
    description: '5種類のCAD演算を合計5025回実行',
    button: '長時間テストを開始する',
  },
  {
    kind: 'worker-error-test' as const,
    title: 'Worker異常検知テスト',
    description: '意図的にWorkerの実行エラーを発生させる',
    button: '検証用エラーを発生させる',
  },
  {
    kind: 'timeout-test' as const,
    title: 'タイムアウト検知テスト',
    description: '2秒間応答がない状態を再現する',
    button: 'タイムアウトを検証する',
  },
]

function createEmptyResults(): Record<TestKind, TestResult> {
  return {
    'stl-cube': { lines: [], passed: null },
    'stl-hole-plate': { lines: [], passed: null },
    'step-cube': { lines: [], passed: null },
    'step-hole-plate': { lines: [], passed: null },
    stress: { lines: [], passed: null },
    'stress-long': { lines: [], passed: null },
    'worker-error-test': { lines: [], passed: null },
    'timeout-test': { lines: [], passed: null },
    box: { lines: [], passed: null },
    cylinder: { lines: [], passed: null },
    union: { lines: [], passed: null },
    cut: { lines: [], passed: null },
    fillet: { lines: [], passed: null },
    failure: { lines: [], passed: null },
  }
}
function isMeshTransferValid(mesh: CadMeshData): boolean {
  return (
    mesh.positions instanceof Float32Array &&
    mesh.normals instanceof Float32Array &&
    mesh.indices instanceof Uint32Array &&
    mesh.edges instanceof Float32Array &&
    mesh.positions.length === mesh.vertexCount * 3 &&
    mesh.normals.length === mesh.positions.length &&
    mesh.indices.length === mesh.triangleCount * 3 &&
    mesh.edges.length === mesh.edgeSegmentCount * 6
  )
}

function isMeshVerified(mesh?: CadMeshData): boolean {
  return Boolean(
    mesh &&
    isMeshTransferValid(mesh) &&
    mesh.accuracy.passed
  )
}

function meshResultLines(
  mesh?: CadMeshData,
): string[] {
  if (!mesh) {
    return ['メッシュデータ: 未受信']
  }

  const transferPassed = isMeshTransferValid(mesh)

  const bytes =
    mesh.positions.byteLength +
    mesh.normals.byteLength +
    mesh.indices.byteLength +
    mesh.edges.byteLength

  return [
    `メッシュ変換時間: ${mesh.meshDuration.toFixed(2)} ms`,
    `頂点数: ${mesh.vertexCount}`,
    `三角形数: ${mesh.triangleCount}`,
    `輪郭線分数: ${mesh.edgeSegmentCount}`,
    `CAD面グループ数: ${mesh.faceGroups.length}`,
    `CAD辺グループ数: ${mesh.edgeGroups.length}`,
    `描画用バッファ容量: ${(bytes / 1024).toFixed(2)} KB`,
    `メッシュ転送検証: ${transferPassed ? '合格' : '不合格'}`,
    `メッシュ近似体積: ${mesh.accuracy.meshVolume.toFixed(6)} mm³`,
    `メッシュ体積誤差: ${mesh.accuracy.volumeError.toFixed(6)} mm³`,
    `メッシュ体積誤差率: ${mesh.accuracy.volumeErrorPercent.toFixed(6)} %`,
    `外接範囲最大誤差: ${mesh.accuracy.boundsError.toFixed(6)} mm`,
    `メッシュ寸法精度: ${mesh.accuracy.boundsPassed ? '合格' : '不合格'}`,
    `メッシュ体積精度: ${mesh.accuracy.volumePassed ? '合格' : '不合格'}`,
    `メッシュ精度検証: ${mesh.accuracy.passed ? '合格' : '不合格'}`,
  ]
}
type CadKernelTestProps = {
  onMesh: (mesh: CadMeshData) => void
}

export default function CadKernelTest({
  onMesh,
}: CadKernelTestProps) {
  const workerRef = useRef<Worker | null>(null)
  const timeoutRef = useRef<number | null>(null)
  const pendingTestRef = useRef<TestKind | null>(null)

  const [memory, setMemory] = useState<
    CadMemorySnapshot | null
  >(null)

  const [status, setStatus] = useState<Status>('idle')
  const [results, setResults] = useState<string[]>([])
  const [testResults, setTestResults] = useState(
    createEmptyResults,
  )

  const isTesting = status.startsWith('testing-')

  useEffect(() => {
    return () => {
      const worker = workerRef.current

      workerRef.current = null
      pendingTestRef.current = null
      worker?.terminate()

      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current)
        timeoutRef.current = null
      }
    }
  }, [])

  function clearTimer() {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current)
      timeoutRef.current = null
    }
  }

  function updateTestResult(
    kind: TestKind,
    lines: string[],
    passed: boolean | null,
    download?: ExportDownload,
  ) {
    setTestResults((previous) => ({
      ...previous,
      [kind]: {
        lines,
        passed,
        ...(download ? { download } : {}),
      },
    }))
  }

  function fail(message: string) {
    clearTimer()

    const kind = pendingTestRef.current

    if (kind !== null) {
      updateTestResult(
        kind,
        ['処理: 失敗', message],
        false,
      )
    }

    pendingTestRef.current = null

    const failedWorker = workerRef.current

    workerRef.current = null
    failedWorker?.terminate()

    setMemory(null)
    setStatus('error')
    setResults([
      'CAD計算エンジン: エラー',
      message,
    ])
  }

  function cancelCalculation() {
    if (status !== 'loading' && !isTesting) return

    clearTimer()

    const kind = pendingTestRef.current
    pendingTestRef.current = null

    const worker = workerRef.current
    workerRef.current = null
    worker?.terminate()

    if (kind !== null) {
      updateTestResult(
        kind,
        [
          '処理を中断しました。',
          '再初期化後に再実行してください。',
        ],
        null,
      )
    }

    setMemory(null)
    setStatus('cancelled')

    setResults([
      'CAD計算エンジン: 中断により停止',
      '再初期化してください。',
      '最後の正常な3Dモデルは維持されます。',
    ])
  }

  function initializeKernel(start: number) {
    setMemory(null)
    const previousWorker = workerRef.current

    workerRef.current = null
    previousWorker?.terminate()
    clearTimer()

    pendingTestRef.current = null

    setStatus('loading')
    setResults(['CAD計算エンジンを起動しています...'])
    setTestResults(createEmptyResults())

    try {
      const worker = new Worker(
        new URL('./cadKernel.worker.ts', import.meta.url),
        { type: 'module' },
      )

      workerRef.current = worker

      worker.onmessage = (
        event: MessageEvent<
          KernelMessage & {
            memory?: CadMemorySnapshot | null
          }
        >,
      ) => {
        if (workerRef.current !== worker) return

        const data = event.data

        setMemory(data.memory ?? null)

        if (data.type === 'stress-progress') {
          const kind = pendingTestRef.current

          if (kind !== 'stress' && kind !== 'stress-long') return

          updateTestResult(
            kind,
            [
              '連続演算を実行しています...',
              `進捗: ${data.completedOperations} / ${data.plannedOperations} 回`,
              `現在確保容量: ${(data.memory.capacityBytes / 1024 ** 2).toFixed(2)} MiB`,
            ],
            null,
          )

          return
        }

        clearTimer()

        if (data.type === 'initialized') {
          const totalDuration =
            performance.now() - start

          setStatus('ready')

          setResults([
            'CAD計算エンジン: 初期化成功',
            'replicad: 1.2.2',
            'replicad-opencascadejs: 1.2.1',
            '実行方式: WebAssembly / Web Worker',
            `エンジン初期化時間: ${data.duration.toFixed(2)} ms`,
            `全体起動時間: ${totalDuration.toFixed(2)} ms`,
          ])
        } else if (
          data.type === 'box-result' ||
          data.type === 'cylinder-result'
        ) {
          const kind =
            data.type === 'box-result'
              ? 'box'
              : 'cylinder'

          const dimensions =
            kind === 'box'
              ? [
                  `幅: ${data.width.toFixed(6)} mm`,
                  `奥行: ${data.depth.toFixed(6)} mm`,
                ]
              : [
                  `直径（X方向）: ${data.width.toFixed(6)} mm`,
                  `直径（Y方向）: ${data.depth.toFixed(6)} mm`,
                ]

          const passed = data.passed && isMeshVerified(data.mesh)

          updateTestResult(
            kind,
            [
              '形状生成: 成功',
              ...dimensions,
              `高さ: ${data.height.toFixed(6)} mm`,
              `計算体積: ${data.volume.toFixed(6)} mm³`,
              `理論体積: ${data.expectedVolume.toFixed(6)} mm³`,
              `体積誤差: ${data.volumeError.toFixed(9)} mm³`,
              `形状生成時間: ${data.duration.toFixed(2)} ms`,
              `寸法検証: ${data.dimensionsPassed ? '合格' : '不合格'}`,
              `体積検証: ${data.volumePassed ? '合格' : '不合格'}`,
              `暫定1秒目標: ${data.duration <= 1000 ? '達成' : '未達成'}`,
              ...meshResultLines(data.mesh),
              `総合判定: ${passed ? '合格' : '不合格'}`,
            ],
            passed,
          )

          if (passed && data.mesh) {
            onMesh(data.mesh)
          }

          pendingTestRef.current = null
          setStatus('ready')
        } else if (
  data.type === 'union-result' ||
  data.type === 'cut-result' ||
  data.type === 'fillet-result'
) {
  const kind =
    data.type === 'union-result'
      ? 'union'
      : data.type === 'cut-result'
        ? 'cut'
        : 'fillet'

  const passed = data.passed && isMeshVerified(data.mesh)

  updateTestResult(
    kind,
    [
      kind === 'union'
        ? '結合演算: 成功'
        : kind === 'cut'
          ? '切削演算: 成功'
          : 'フィレット演算: 成功',
              `計算体積: ${data.volume.toFixed(6)} mm³`,
              `理論体積: ${data.expectedVolume.toFixed(6)} mm³`,
              `体積誤差: ${data.volumeError.toFixed(9)} mm³`,
              `演算時間: ${data.duration.toFixed(2)} ms`,
              `B-rep形状検証: ${data.valid ? '合格' : '不合格'}`,
              `ソリッド数: ${data.solidCount}`,
              `ソリッド数検証: ${data.solidCountPassed ? '合格' : '不合格'}`,
              `体積検証: ${data.volumePassed ? '合格' : '不合格'}`,
              `暫定3秒目標: ${data.performancePassed ? '達成' : '未達成'}`,
              ...meshResultLines(data.mesh),
              `総合判定: ${passed ? '合格' : '不合格'}`,
            ],
            passed,
          )

          if (passed && data.mesh) {
            onMesh(data.mesh)
          }

          pendingTestRef.current = null
          setStatus('ready')

} else if (data.type === 'stl-result') {
          const kind =
            data.kind === 'cube'
              ? 'stl-cube'
              : 'stl-hole-plate'

          if (pendingTestRef.current !== kind) {
            fail('STL出力要求と応答が一致しません。')
            return
          }

          const v = data.validation

          const transferPassed =
            data.buffer instanceof ArrayBuffer &&
            data.buffer.byteLength === data.fileSize &&
            data.fileSize === 84 + v.triangleCount * 50

          const passed =
            data.passed &&
            data.brep.passed &&
            v.passed &&
            transferPassed

          updateTestResult(
            kind,
            [
              `ファイル名: ${data.filename}`,
              '出力形式: バイナリSTL',
              '座標単位: mm換算（STL自体に単位情報なし）',
              `ファイル容量: ${(data.fileSize / 1024).toFixed(2)} KB`,
              `出力時間: ${data.exportDuration.toFixed(3)} ms`,
              `独立検証時間: ${data.validationDuration.toFixed(3)} ms`,
              `線形許容差: ${data.linearTolerance} mm`,
              `角度許容差: ${data.angularTolerance} rad`,
              `B-rep寸法・体積検証: ${data.brep.passed ? '合格' : '不合格'}`,
              `幅: ${(v.max[0] - v.min[0]).toFixed(6)} mm`,
              `奥行: ${(v.max[1] - v.min[1]).toFixed(6)} mm`,
              `高さ: ${(v.max[2] - v.min[2]).toFixed(6)} mm`,
              `三角形数: ${v.triangleCount}`,
              `統合頂点数: ${v.vertexCount}`,
              `辺数: ${v.edgeCount}`,
              `連結成分数: ${v.connectedComponents}`,
              `オイラー標数: ${v.eulerCharacteristic}（期待値: ${v.expectedEulerCharacteristic}）`,
              `境界辺数: ${v.boundaryEdges}`,
              `非多様体辺数: ${v.nonManifoldEdges}`,
              `向き不整合辺数: ${v.inconsistentWindingEdges}`,
              `退化三角形数: ${v.degenerateTriangles}`,
              `不正法線数: ${v.invalidNormals}`,
              `閉じたメッシュ: ${v.closed ? '合格' : '不合格'}`,
              `理論体積: ${data.spec.expectedVolume.toFixed(6)} mm³`,
              `STL近似体積: ${v.volume.toFixed(6)} mm³`,
              `体積誤差率: ${v.volumeErrorPercent.toFixed(6)} %`,
              `外接範囲最大誤差: ${v.maxBoundsError.toFixed(6)} mm`,
              ...(data.negativeTests
                ? [
                    '― STL異常データ検証 ―',
                    ...data.negativeTests.tests.map(
                      (test) =>
                        test.name + ': ' +
                        (test.passed ? '合格' : '不合格') +
                        '（' + test.detail + '）',
                    ),
                    '元STLデータの保護: ' +
                      (data.negativeTests.originalPreserved
                        ? '正常'
                        : '異常'),
                    '異常系テスト処理時間: ' +
                      data.negativeTests.duration.toFixed(3) +
                      ' ms',
                    '異常系総合判定: ' +
                      (data.negativeTests.passed
                        ? '合格'
                        : '不合格'),
                  ]
                : []),
              `バッファ転送検証: ${transferPassed ? '合格' : '不合格'}`,
              `総合判定: ${passed ? '合格' : '不合格'}`,
            ],
            passed,
            passed
              ? {
                  filename: data.filename,
                  buffer: data.buffer,
                  mimeType: 'model/stl',
                }
              : undefined,
          )

          pendingTestRef.current = null
          setStatus('ready')
        } else if (data.type === 'step-result') {
          const kind =
            data.kind === 'cube'
              ? 'step-cube'
              : 'step-hole-plate'

          if (pendingTestRef.current !== kind) {
            fail('STEP出力要求と応答が一致しません。')
            return
          }

          const restored = data.reimported

          const transferPassed =
            data.buffer instanceof ArrayBuffer &&
            data.buffer.byteLength === data.fileSize &&
            data.fileSize > 0

          const passed =
            data.passed &&
            transferPassed

          updateTestResult(
            kind,
            [
              'ファイル名: ' + data.filename,
              '出力形式: STEP',
              '単位: mm',
              'ファイル容量: ' +
                (data.fileSize / 1024).toFixed(2) + ' KB',
              '出力時間: ' +
                data.exportDuration.toFixed(3) + ' ms',
              '再読込時間: ' +
                data.importDuration.toFixed(3) + ' ms',
              'STEP基本形式検証: ' +
                (data.formatPassed ? '合格' : '不合格'),
              'mm単位宣言: ' +
                (data.mmUnitDeclared ? '確認済み' : '未確認'),
              '出力前B-rep検証: ' +
                (data.original.passed ? '合格' : '不合格'),
              '― STEP再読込結果 ―',
              '幅: ' +
                (restored.max[0] - restored.min[0]).toFixed(6) + ' mm',
              '奥行: ' +
                (restored.max[1] - restored.min[1]).toFixed(6) + ' mm',
              '高さ: ' +
                (restored.max[2] - restored.min[2]).toFixed(6) + ' mm',
              '理論体積: ' +
                data.spec.expectedVolume.toFixed(6) + ' mm³',
              '出力前体積: ' +
                data.original.volume.toFixed(6) + ' mm³',
              '復元後体積: ' +
                restored.volume.toFixed(6) + ' mm³',
              '体積誤差: ' +
                restored.volumeError.toFixed(9) + ' mm³',
              '外接範囲最大誤差: ' +
                restored.maxBoundsError.toFixed(9) + ' mm',
              'ソリッド数: ' + restored.solidCount,
              '復元後B-rep妥当性: ' +
                (restored.valid ? '合格' : '不合格'),
              '再読込精度検証: ' +
                (restored.passed ? '合格' : '不合格'),
              '元形状の保護: ' +
                (data.originalPreserved ? '正常' : '異常'),
              'バッファ転送検証: ' +
                (transferPassed ? '合格' : '不合格'),
              '総合判定: ' +
                (passed ? '合格' : '不合格'),
            ],
            passed,
            passed
              ? {
                  filename: data.filename,
                  buffer: data.buffer,
                  mimeType: 'model/step',
                }
              : undefined,
          )

          pendingTestRef.current = null
          setStatus('ready')
        } else if (data.type === 'stress-result') {
          const kind = pendingTestRef.current

          if (kind !== 'stress' && kind !== 'stress-long') return

          const growthBytes = data.afterWarmupBytes === null
            ? null
            : data.endCapacityBytes - data.afterWarmupBytes

          updateTestResult(
            kind,
            [
              `実行回数: ${data.completedOperations} / ${data.plannedOperations} 回`,
              `失敗回数: ${data.failedOperations}`,
              `最初の失敗: ${data.firstFailure ?? 'なし'}`,
              `開始時確保容量: ${(data.startCapacityBytes / 1024 ** 2).toFixed(2)} MiB`,
              `ウォームアップ後: ${data.afterWarmupBytes === null ? '未計測' : (data.afterWarmupBytes / 1024 ** 2).toFixed(2) + ' MiB'}`,
              `終了時確保容量: ${(data.endCapacityBytes / 1024 ** 2).toFixed(2)} MiB`,
              `最大確保容量: ${(data.peakCapacityBytes / 1024 ** 2).toFixed(2)} MiB`,
              `本計測中の容量増加: ${growthBytes === null ? '未計測' : (growthBytes / 1024 ** 2).toFixed(2) + ' MiB'}`,
              `全体処理時間: ${(data.duration / 1000).toFixed(2)} 秒`,
              `平均演算処理時間: ${data.averageOperationDuration.toFixed(2)} ms`,
              `最大演算処理時間: ${data.maxOperationDuration.toFixed(2)} ms`,
              `暫定メモリ停止基準: ${data.memoryLimitExceeded ? '超過' : '範囲内'}`,
              `総合判定: ${data.passed ? '合格' : '不合格'}`,
            ],
            data.passed,
          )

          pendingTestRef.current = null
          setStatus('ready')
        } else if (data.type === 'failure-result') {
  updateTestResult(
    'failure',
    [
      `過大フィレットの拒否: ${data.invalidFilletRejected ? '合格' : '不合格'}`,
      `フィレット処理結果: ${data.filletMessage}`,
      `空形状の拒否: ${data.emptyCutRejected ? '合格' : '不合格'}`,
      `切削処理結果: ${data.cutMessage}`,
      `元の形状の体積: ${data.originalVolume.toFixed(6)} mm³`,
      `元のB-rep形状検証: ${data.originalValid ? '合格' : '不合格'}`,
      `元の形状の維持: ${data.originalPreserved ? '合格' : '不合格'}`,
      `復旧後の体積: ${data.recoveryVolume.toFixed(6)} mm³`,
      `復旧後の演算時間: ${data.recoveryDuration.toFixed(2)} ms`,
      `復旧後の正常演算: ${data.recoveryPassed ? '合格' : '不合格'}`,
      `総合判定: ${data.passed ? '合格' : '不合格'}`,
    ],
    data.passed,
  )

  pendingTestRef.current = null
  setStatus('ready')
} else if (data.type === 'error') {
  fail(data.message)
}

      }

      worker.onmessageerror = () => {
        if (workerRef.current !== worker) return

        fail('Workerの応答データを受信できませんでした。')
      }

      worker.onerror = (event) => {
        if (workerRef.current !== worker) return

        fail(event.message || 'Web Workerの実行エラー')
      }

      timeoutRef.current = window.setTimeout(() => {
        fail('CAD計算エンジンの初期化がタイムアウトしました。')
      }, 120000)

      worker.postMessage({
        type: 'initialize',
      })
    } catch (error) {
      fail(
        error instanceof Error
          ? error.message
          : String(error),
      )
    }
  }

  function runTest(kind: TestKind) {
    const worker = workerRef.current

    if (!worker || status !== 'ready') return

    clearTimer()

    pendingTestRef.current = kind

    setStatus(`testing-${kind}`)

    updateTestResult(
      kind,
      ['形状を計算しています...'],
      null,
    )

    timeoutRef.current = window.setTimeout(() => {
      fail('形状計算がタイムアウトしました。')
    }, kind === 'timeout-test'
      ? 2000
      : (kind === 'stress' || kind === 'stress-long')
        ? 300000
        : 30000)

    try {
      worker.postMessage({ type: kind })
    } catch (error) {
      fail(
        error instanceof Error
          ? error.message
          : String(error),
      )
    }
  }

  return (
    <section
      style={{
        marginTop: '32px',
        padding: '24px',
        background: '#1e293b',
        borderRadius: '12px',
      }}
    >
      <h2>CAD形状計算エンジン検証</h2>

      <p style={{ color: '#94a3b8' }}>
        Phase 00.4 / 00.5 / 00.6 / 00.7 / 00.10 - OpenCascade / WebAssembly / Three.js
      </p>

      <button
        onClick={(event) => initializeKernel(event.timeStamp)}
        disabled={
          status === 'loading' ||
          status === 'ready' ||
          isTesting
        }
        style={buttonStyle}
      >
        {status === 'loading'
          ? '初期化中...'
          : status === 'ready' || isTesting
            ? '初期化完了'
            : status === 'error' || status === 'cancelled'
              ? '再起動する'
              : 'CAD計算エンジンを起動する'}
      </button>

      {(status === 'loading' || isTesting) && (
        <button
          onClick={cancelCalculation}
          style={{
            ...buttonStyle,
            background: '#b91c1c',
            marginLeft: '8px',
          }}
        >
          処理を中断する
        </button>
      )}

      <div
        style={{
          marginTop: '16px',
          color:
            status === 'error'
              ? '#f87171'
              : status === 'ready' || isTesting
                ? '#4ade80'
                : '#ffffff',
        }}
      >
        {results.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>

      <section
        style={{
          marginTop: '24px',
          padding: '16px',
          background: '#1e293b',
          borderRadius: '8px',
        }}
      >
        <h3>WebAssemblyメモリ計測</h3>

        {memory ? (
          <div>
            <p>初期確保容量: {(memory.initialCapacityBytes / 1024 ** 2).toFixed(2)} MiB</p>
            <p>現在確保容量: {(memory.capacityBytes / 1024 ** 2).toFixed(2)} MiB</p>
            <p>最大確保容量: {(memory.peakCapacityBytes / 1024 ** 2).toFixed(2)} MiB</p>
            <p>容量増加の観測回数: {memory.growthEvents}</p>
            <p>計測回数: {memory.sampleCount}</p>
          </div>
        ) : (
          <p>メモリ情報は未取得です。</p>
        )}

        <p style={{ color: '#94a3b8', fontSize: '14px' }}>
          直近の計測結果です。確保容量は実際の使用量とは異なります。
        </p>
      </section>

      {shapeTests.map((test) => {
        const result = testResults[test.kind]
        const download = result.download

        const running =
          status === `testing-${test.kind}`

        return (
          <section
            key={test.kind}
            style={{
              marginTop: '24px',
              paddingTop: '16px',
              borderTop: '1px solid #475569',
            }}
          >
            <h3>{test.title}</h3>

            <p style={{ color: '#94a3b8' }}>
              {test.description}
            </p>

            <button
              onClick={() => runTest(test.kind)}
              disabled={status !== 'ready'}
              style={{
                ...buttonStyle,
                opacity: status === 'ready' ? 1 : 0.5,
                cursor:
                  status === 'ready'
                    ? 'pointer'
                    : 'not-allowed',
              }}
            >
              {running
                ? '形状計算中...'
                : test.button}
            </button>

            {download && result.passed === true && (
              <button
                onClick={() => downloadExportFile(download)}
                disabled={status !== 'ready'}
                style={{
                  ...buttonStyle,
                  background: '#15803d',
                  marginLeft: '8px',
                }}
              >
                ファイルをダウンロード
              </button>
            )}

            {running && (
              <button
                onClick={cancelCalculation}
                style={{
                  ...buttonStyle,
                  background: '#b91c1c',
                  marginLeft: '8px',
                }}
              >
                処理を中断する
              </button>
            )}

            <div
              style={{
                marginTop: '16px',
                color:
                  result.passed === true
                    ? '#4ade80'
                    : result.passed === false
                      ? '#f87171'
                      : '#ffffff',
              }}
            >
              {result.lines.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          </section>
        )
      })}
    </section>
  )
}
