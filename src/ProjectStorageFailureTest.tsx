import { useState } from 'react'

import {
  runStorageFailureTests,
  type StorageFailureSummary,
} from './projectStorageFailureTests'

export default function ProjectStorageFailureTest() {
  const [running, setRunning] = useState(false)

  const [summary, setSummary] =
    useState<StorageFailureSummary | null>(null)

  const [error, setError] = useState('')

  async function run() {
    setRunning(true)
    setSummary(null)
    setError('')

    try {
      setSummary(await runStorageFailureTests())
    } catch (cause: unknown) {
      setError(
        cause instanceof Error
          ? cause.message
          : String(cause),
      )
    } finally {
      setRunning(false)
    }
  }

  function downloadRecoveryFile() {
    const bytes = summary?.recoveryFile

    if (!bytes) return

    const url = URL.createObjectURL(
      new Blob(
        [new Uint8Array(bytes)],
        { type: 'application/zip' },
      ),
    )

    const link = document.createElement('a')

    link.href = url
    link.download = 'design-studio-recovery-test.dstudio'

    document.body.appendChild(link)

    try {
      link.click()
    } finally {
      link.remove()

      window.setTimeout(() => {
        URL.revokeObjectURL(url)
      }, 1000)
    }
  }

  const passed = summary?.results.filter(
    (test) => test.passed,
  ).length ?? 0

  const allPassed =
    passed === 7 && summary?.results.length === 7

  const buttonStyle = {
    padding: '12px 18px',
    background: '#2563eb',
    color: '#ffffff',
    border: 'none',
    borderRadius: '8px',
    cursor: 'pointer',
  }

  return (
    <>
      <hr style={{
        margin: '24px 0',
        border: 'none',
        borderTop: '1px solid #475569',
      }}/>

      <h3>保存異常・容量不足テスト</h3>

      <button
        onClick={() => void run()}
        disabled={running}
        style={buttonStyle}
      >
        {running
          ? '異常保存テスト中...'
          : '保存異常テストを実行する'}
      </button>

      {error && (
        <p style={{ color: '#f87171' }}>{error}</p>
      )}

      {summary && (
        <>
          <h3 style={{
            color: allPassed ? '#4ade80' : '#f87171',
          }}>
            総合判定: {allPassed ? '合格' : '不合格'}
            {' '}
            ({passed} / {summary.results.length})
          </h3>

          {summary.results.map((test) => (
            <div key={test.title} style={{
              background: '#0f172a',
              borderRadius: '8px',
              padding: '12px 16px',
              marginTop: '8px',
            }}>
              <p style={{
                color: test.passed
                  ? '#4ade80'
                  : '#f87171',
              }}>
                {test.title}: {test.passed ? '合格' : '不合格'}
              </p>

              <p>{test.detail}</p>

              <p>処理時間: {test.duration.toFixed(2)} ms</p>
            </div>
          ))}

          {summary.recoveryFile && (
            <button
              onClick={downloadRecoveryFile}
              style={{ ...buttonStyle, marginTop: '16px' }}
            >
              退避ファイルをダウンロード
            </button>
          )}
        </>
      )}
    </>
  )
}
