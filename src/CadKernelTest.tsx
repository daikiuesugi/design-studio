
import { useEffect, useRef, useState } from 'react'

type ShapeKind = 'box' | 'cylinder'

type Status =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'testing-box'
  | 'testing-cylinder'
  | 'error'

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
]

export default function CadKernelTest() {
  const workerRef = useRef<Worker | null>(null)
  const timeoutRef = useRef<number | null>(null)
  const pendingShapeRef = useRef<ShapeKind | null>(null)

  const [status, setStatus] = useState<Status>('idle')
  const [results, setResults] = useState<string[]>([])

  const [shapeResults, setShapeResults] = useState<
    Record<ShapeKind, TestResult>
  >({
    box: { lines: [], passed: null },
    cylinder: { lines: [], passed: null },
  })

  const isTesting =
    status === 'testing-box' ||
    status === 'testing-cylinder'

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

  function updateShapeResult(
    kind: ShapeKind,
    lines: string[],
    passed: boolean | null,
  ) {
    setShapeResults((previous) => ({
      ...previous,
      [kind]: { lines, passed },
    }))
  }

  function fail(message: string) {
    clearTimer()

    const kind = pendingShapeRef.current

    if (kind !== null) {
      updateShapeResult(
        kind,
        ['形状生成: 失敗', message],
        false,
      )
    }

    pendingShapeRef.current = null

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

    pendingShapeRef.current = null

    setStatus('loading')
    setResults(['CAD計算エンジンを起動しています...'])

    setShapeResults({
      box: { lines: [], passed: null },
      cylinder: { lines: [], passed: null },
    })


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

          updateShapeResult(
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
              `総合判定: ${data.passed ? '合格' : '不合格'}`,
            ],
            data.passed,
          )

          pendingShapeRef.current = null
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

  function generateShape(kind: ShapeKind) {
    const worker = workerRef.current

    if (!worker || status !== 'ready') return

    clearTimer()

    pendingShapeRef.current = kind

    setStatus(
      kind === 'box'
        ? 'testing-box'
        : 'testing-cylinder',
    )

    updateShapeResult(
      kind,
      ['形状を生成しています...'],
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
        Phase 00.4 - OpenCascade / WebAssembly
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
        const result = shapeResults[test.kind]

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
              onClick={() => generateShape(test.kind)}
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
