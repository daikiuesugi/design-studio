import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react'

import type {
  BasicConstraintTestResult,
} from './sketchConstraintTests'

import type { SketchSolveState } from './sketchSolver'
import type { SketchStressResult } from './sketchStressTest'

type TestKind =
  | 'basic-tests'
  | 'dimension-tests'
  | 'diagnostic-tests'
  | 'stress-test'
  | 'long-stress-test'
  | 'worker-error'
  | 'timeout-test'

type Status =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'testing'
  | 'error'

type KernelMessage =
  | {
      type: 'initialized'
      success: true
      duration: number
    }
  | {
      type:
        | 'basic-tests-result'
        | 'dimension-tests-result'
        | 'diagnostic-tests-result'
      success: true
      results: BasicConstraintTestResult[]
      duration: number
    }
  | {
      type: 'stress-test-result'
      success: true
      result: SketchStressResult
    }
  | {
      type: 'error'
      success: false
      message: string
    }

const buttonStyle: CSSProperties = {
  padding: '12px 24px',
  background: '#2563eb',
  color: '#ffffff',
  border: 'none',
  borderRadius: '8px',
  cursor: 'pointer',
}

const stateLabels: Record<SketchSolveState, string> = {
  'fully-constrained': '完全拘束',
  'under-constrained': '部分拘束',
  'over-constrained': '過剰拘束',
  conflicting: '矛盾拘束',
  redundant: '冗長拘束',
  failed: '計算失敗',
}

export default function SketchConstraintTest() {
  const workerRef = useRef<Worker | null>(null)
  const timeoutRef = useRef<number | null>(null)

  const [status, setStatus] =
    useState<Status>('idle')

  const [results, setResults] =
    useState<string[]>([])

  const [testResults, setTestResults] =
    useState<BasicConstraintTestResult[] | null>(null)

  const [testDuration, setTestDuration] =
    useState(0)

  const [stressResult, setStressResult] =
    useState<SketchStressResult | null>(null)

  const [testKind, setTestKind] =
    useState<TestKind>('basic-tests')

  useEffect(() => {
    return () => {
      const worker = workerRef.current
      workerRef.current = null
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

  function stopWorker() {
    clearTimer()

    const worker = workerRef.current
    workerRef.current = null
    worker?.terminate()
  }

  function fail(message: string) {
    stopWorker()
    setStatus('error')
    setResults([message])
  }

  function initialize(start: number) {
    stopWorker()

    setStatus('loading')
    setTestKind('basic-tests')
    setResults(['拘束計算エンジンを初期化中...'])
    setTestResults(null)
    setStressResult(null)
    setTestDuration(0)

    try {
      const worker = new Worker(
        new URL(
          './sketchConstraint.worker.ts',
          import.meta.url,
        ),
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
          setStatus('ready')

          setResults([
            '拘束計算エンジン: 初期化成功',
            'PlaneGCS: 1.3.0',
            '実行方式: WebAssembly / Web Worker',
            `エンジン初期化時間: ${data.duration.toFixed(2)} ms`,
            `全体起動時間: ${(performance.now() - start).toFixed(2)} ms`,
          ])
        } else if (
          data.type === 'basic-tests-result' ||
          data.type === 'dimension-tests-result' ||
          data.type === 'diagnostic-tests-result'
        ) {
          setTestResults(data.results)
          setTestDuration(data.duration)
          setStatus('ready')
        } else if (data.type === 'stress-test-result') {
          setStressResult(data.result)
          setStatus('ready')
        } else if (data.type === 'error') {
          fail(data.message)
        }
      }

      worker.onerror = (event) => {
        if (workerRef.current !== worker) return

        fail(
          event.message ||
          'Workerの実行エラーが発生しました。',
        )
      }

      worker.onmessageerror = () => {
        if (workerRef.current !== worker) return

        fail('Workerのメッセージ受信に失敗しました。')
      }

      timeoutRef.current = window.setTimeout(() => {
        fail('エンジンの初期化がタイムアウトしました。')
      }, 120000)

      worker.postMessage({ type: 'initialize' })
    } catch (error: unknown) {
      fail(
        error instanceof Error
          ? error.message
          : String(error),
      )
    }
  }

  function runTests(kind: TestKind) {
    const worker = workerRef.current

    if (!worker || status !== 'ready') return

    clearTimer()

    setStatus('testing')
    setTestKind(kind)
    setTestResults(null)
    setStressResult(null)
    setTestDuration(0)

    timeoutRef.current = window.setTimeout(() => {
      fail('拘束計算がタイムアウトしました。')
    }, kind === 'timeout-test'
      ? 2000
      : kind === 'stress-test' ||
        kind === 'long-stress-test'
        ? 120000
        : 30000)

    try {
      worker.postMessage({ type: kind })
    } catch (error: unknown) {
      fail(
        error instanceof Error
          ? error.message
          : String(error),
      )
    }
  }

  function stop() {
    stopWorker()
    setStatus('idle')
    setResults([
      '拘束計算エンジンを停止しました。',
    ])
  }

  const active =
    status === 'loading' ||
    status === 'ready' ||
    status === 'testing'

  const passedCount =
    testResults?.filter((result) => result.passed)
      .length ?? 0

  const expectedCount =
    testKind === 'basic-tests'
      ? 6
      : testKind === 'dimension-tests'
        ? 3
        : 5

  const allPassed =
    testResults !== null &&
    testResults.length === expectedCount &&
    passedCount === expectedCount

  return (
    <section
      style={{
        marginTop: '24px',
        padding: '20px',
        background: '#1e293b',
        borderRadius: '8px',
      }}
    >
      <h2>幾何拘束計算エンジン検証</h2>

      <p style={{ color: '#94a3b8' }}>
        Phase 00.8 - PlaneGCS / WebAssembly
      </p>

      <button
        onClick={(event) => initialize(event.timeStamp)}
        disabled={active}
        style={buttonStyle}
      >
        {status === 'loading'
          ? '初期化中...'
          : active
            ? '初期化完了'
            : 'エンジンを初期化する'}
      </button>

      {active && (
        <button
          onClick={stop}
          style={{
            ...buttonStyle,
            background: '#b91c1c',
            marginLeft: '8px',
          }}
        >
          エンジンを停止する
        </button>
      )}

      <div
        style={{
          color:
            status === 'error'
              ? '#f87171'
              : status === 'ready' || status === 'testing'
                ? '#4ade80'
                : '#e2e8f0',
        }}
      >
        {results.map((text) => (
          <p key={text}>{text}</p>
        ))}
      </div>

      <hr
        style={{
          margin: '24px 0',
          border: 'none',
          borderTop: '1px solid #475569',
        }}
      />

      <h3>幾何拘束・寸法拘束テスト</h3>

      <p style={{ color: '#94a3b8' }}>
        基本拘束・既知解・寸法変更後の再計算を検証
      </p>

      <button
        onClick={() => runTests('basic-tests')}
        disabled={status !== 'ready'}
        style={{
          ...buttonStyle,
          opacity: status === 'ready' ? 1 : 0.5,
        }}
      >
        {status === 'testing' && testKind === 'basic-tests'
          ? '拘束計算中...'
          : '基本拘束テストを実行する'}
      </button>

      <button
        onClick={() => runTests('dimension-tests')}
        disabled={status !== 'ready'}
        style={{
          ...buttonStyle,
          marginLeft: '8px',
          opacity: status === 'ready' ? 1 : 0.5,
        }}
      >
        {status === 'testing' && testKind === 'dimension-tests'
          ? '寸法計算中...'
          : '寸法拘束テストを実行する'}
      </button>

      <button
        onClick={() => runTests('diagnostic-tests')}
        disabled={status !== 'ready'}
        style={{
          ...buttonStyle,
          marginLeft: '8px',
          opacity: status === 'ready' ? 1 : 0.5,
        }}
      >
        {status === 'testing' && testKind === 'diagnostic-tests'
          ? '拘束診断中...'
          : '拘束診断テストを実行する'}
      </button>

      {testResults && (
        <>
          <h3
            style={{
              color: allPassed
                ? '#4ade80'
                : '#f87171',
            }}
          >
            {testKind === 'basic-tests'
              ? '基本拘束'
              : testKind === 'dimension-tests'
                ? '寸法拘束'
                : '拘束診断'}
            {' '}総合判定: {allPassed ? '合格' : '不合格'}
            {' '}
            ({passedCount} / {testResults.length})
          </h3>

          <p>
            全体処理時間: {testDuration.toFixed(2)} ms
          </p>

          {testResults.map((test) => (
            <div
              key={test.id}
              style={{
                marginTop: '12px',
                padding: '16px',
                background: '#0f172a',
                borderRadius: '8px',
              }}
            >
              <h4
                style={{
                  marginTop: 0,
                  color: test.passed
                    ? '#4ade80'
                    : '#f87171',
                }}
              >
                {test.title}: {test.passed ? '合格' : '不合格'}
              </h4>

              {test.result && (
                <>
                  <p>
                    拘束状態: {stateLabels[test.result.state]}
                  </p>

                  {test.expectedState && (
                    <p>
                      期待する拘束状態:
                      {' '}
                      {stateLabels[test.expectedState]}
                    </p>
                  )}

                  <p>
                    自由度: {test.result.degreesOfFreedom}
                  </p>

                  <p>
                    計算結果:
                    {' '}
                    {test.result.accepted ? '採用' : '不採用'}
                  </p>

                  <p>
                    矛盾拘束ID:
                    {' '}
                    {test.result.conflictingConstraintIds.join(', ') || 'なし'}
                  </p>

                  <p>
                    冗長拘束ID:
                    {' '}
                    {test.result.redundantConstraintIds.join(', ') || 'なし'}
                  </p>

                  <p>
                    部分冗長拘束ID:
                    {' '}
                    {test.result.partiallyRedundantConstraintIds.join(', ') || 'なし'}
                  </p>

                  <p>
                    ソルバー応答: {test.result.solverStatus}
                  </p>

                  <p>
                    演算時間: {test.result.solveDuration.toFixed(3)} ms
                  </p>

                  <p>
                    最大座標誤差:
                    {' '}
                    {test.maxPositionError !== null
                      ? `${test.maxPositionError.toFixed(6)} mm`
                      : '計測不可'}
                  </p>

                  <p>
                    独立精度検証:
                    {' '}
                    {test.result.validation?.passed
                      ? '合格'
                      : test.expectedAccepted === false &&
                        !test.result.accepted
                        ? '対象外（計算結果を不採用）'
                        : '未合格'}
                  </p>
                </>
              )}

              <p>
                元データの保護:
                {' '}
                {test.inputUnchanged ? '正常' : '異常'}
              </p>

              {test.error && (
                <p style={{ color: '#f87171' }}>
                  {test.error}
                </p>
              )}
            </div>
          ))}
        </>
      )}
      <hr
        style={{
          margin: '24px 0',
          border: 'none',
          borderTop: '1px solid #475569',
        }}
      />

      <h3>連続拘束計算テスト</h3>

      <p style={{ color: '#94a3b8' }}>
        通常テスト: 1,470回 / 長時間テスト: 70,070回
      </p>

      <button
        onClick={() => runTests('stress-test')}
        disabled={status !== 'ready'}
        style={{
          ...buttonStyle,
          opacity: status === 'ready' ? 1 : 0.5,
        }}
      >
        {status === 'testing' && testKind === 'stress-test'
          ? '連続拘束計算中...'
          : '連続拘束計算テストを実行する'}
      </button>

      <button
        onClick={() => runTests('long-stress-test')}
        disabled={status !== 'ready'}
        style={{
          ...buttonStyle,
          marginLeft: '8px',
          opacity: status === 'ready' ? 1 : 0.5,
        }}
      >
        {status === 'testing' && testKind === 'long-stress-test'
          ? '長時間拘束計算中...'
          : '長時間拘束計算テストを実行する'}
      </button>

      {stressResult && (
        <div style={{
          color: stressResult.passed
            ? '#4ade80'
            : '#f87171',
        }}>
          <p>
            実行回数:
            {' '}
            {stressResult.completedTests}
            {' / '}
            {stressResult.expectedTests} 回
          </p>

          <p>合格回数: {stressResult.passedTests}</p>

          <p>失敗回数: {stressResult.failedTests}</p>

          <p>
            最初の失敗:
            {' '}
            {stressResult.firstFailure ?? 'なし'}
          </p>

          <p>
            元データ保護失敗:
            {' '}
            {stressResult.inputProtectionFailures} 回
          </p>

          <p>
            最大座標誤差:
            {' '}
            {stressResult.maxPositionError !== null
              ? stressResult.maxPositionError.toFixed(6) + ' mm'
              : '計測不可'}
          </p>

          <p>
            全体処理時間:
            {' '}
            {(stressResult.totalDuration / 1000).toFixed(3)} 秒
          </p>

          <p>
            本計測回数:
            {' '}
            {stressResult.measuredTests} 回
          </p>

          <p>
            本計測処理時間:
            {' '}
            {(stressResult.measuredDuration / 1000).toFixed(3)} 秒
          </p>

          <p>
            平均テスト処理時間:
            {' '}
            {stressResult.averageTestDuration.toFixed(3)} ms
          </p>

          <p>
            最大ソルバー演算時間:
            {' '}
            {stressResult.maxSolveDuration.toFixed(3)} ms
          </p>

          <p>総合判定: {stressResult.passed ? '合格' : '不合格'}</p>
        </div>
      )}

      <p style={{ color: '#94a3b8', fontSize: '13px' }}>
        WebAssemblyメモリ容量は未計測です。
      </p>
      <hr
        style={{
          margin: '24px 0',
          border: 'none',
          borderTop: '1px solid #475569',
        }}
      />

      <h3>拘束Worker異常検出テスト</h3>

      <p style={{ color: '#94a3b8' }}>
        意図的に異常を発生させ、停止処理を確認する
      </p>

      <button
        onClick={() => runTests('worker-error')}
        disabled={status !== 'ready'}
        style={{
          ...buttonStyle,
          opacity: status === 'ready' ? 1 : 0.5,
        }}
      >
        検証用Workerエラーを発生させる
      </button>

      <button
        onClick={() => runTests('timeout-test')}
        disabled={status !== 'ready'}
        style={{
          ...buttonStyle,
          marginLeft: '8px',
          opacity: status === 'ready' ? 1 : 0.5,
        }}
      >
        タイムアウトを検証する
      </button>

      {status === 'testing' &&
        testKind === 'timeout-test' && (
          <p>タイムアウトを検証中...</p>
        )}

      {status === 'error' &&
        (
          testKind === 'worker-error' ||
          testKind === 'timeout-test'
        ) && (
          <div style={{ color: '#f87171' }}>
            {results.map((text) => (
              <p key={text}>{text}</p>
            ))}

            <p>
              エンジンを再初期化してください。
            </p>
          </div>
        )}
    </section>
  )
}
