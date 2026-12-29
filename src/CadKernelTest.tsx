
import { useEffect, useRef, useState } from 'react'
import type { CadMeshData } from './cadMesh'

type TestKind =
  | 'box'
  | 'cylinder'
  | 'union'
  | 'cut'
  | 'fillet'
  | 'failure'
type Status =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'error'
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
  | {
      type: 'error'
      success: false
      message: string
    }

type TestResult = {
  lines: string[]
  passed: boolean | null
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
]

function createEmptyResults(): Record<TestKind, TestResult> {
  return {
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

  const [status, setStatus] = useState<Status>('idle')
  const [results, setResults] = useState<string[]>([])
  const [testResults, setTestResults] = useState(
    createEmptyResults,
  )

  const isTesting = status.startsWith('testing-')

  useEffect(() => {
    return () => {
      workerRef.current?.terminate()

      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current)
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
  ) {
    setTestResults((previous) => ({
      ...previous,
      [kind]: { lines, passed },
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

    workerRef.current?.terminate()
    workerRef.current = null

    setStatus('error')
    setResults([
      'CAD計算エンジン: エラー',
      message,
    ])
  }

  function initializeKernel(start: number) {
    workerRef.current?.terminate()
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
        event: MessageEvent<KernelMessage>,
      ) => {
        if (workerRef.current !== worker) return

        clearTimer()

        const data = event.data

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
    }, 30000)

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
        Phase 00.4 / 00.5 / 00.6 - OpenCascade / WebAssembly / Three.js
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
            : status === 'error'
              ? '再起動する'
              : 'CAD計算エンジンを起動する'}
      </button>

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

      {shapeTests.map((test) => {
        const result = testResults[test.kind]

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
