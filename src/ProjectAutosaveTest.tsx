import { useState } from 'react'

import { runAutosaveTests } from './projectAutosaveTests'
import type { StorageTestResult } from './projectStorageTests'

export default function ProjectAutosaveTest() {
  const [running, setRunning] = useState(false)

  const [results, setResults] =
    useState<StorageTestResult[] | null>(null)

  const [error, setError] = useState('')

  async function run() {
    setRunning(true)
    setResults(null)
    setError('')

    try {
      setResults(await runAutosaveTests())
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

  const passed = results?.filter(
    (test) => test.passed,
  ).length ?? 0

  return (
    <>
      <hr style={{
        margin: '24px 0',
        border: 'none',
        borderTop: '1px solid #475569',
      }}/>

      <h3>自動保存テスト</h3>

      <button
        onClick={() => void run()}
        disabled={running}
        style={{
          padding: '12px 24px',
          background: '#2563eb',
          color: '#ffffff',
          border: 'none',
          borderRadius: '8px',
          cursor: 'pointer',
        }}
      >
        {running
          ? '自動保存テスト中...'
          : '自動保存テストを実行する'}
      </button>

      {error && (
        <p style={{ color: '#f87171' }}>{error}</p>
      )}

      {results && (
        <>
          <h3 style={{
            color: passed === 7 && results.length === 7
              ? '#4ade80'
              : '#f87171',
          }}>
            総合判定:
            {' '}
            {passed === 7 && results.length === 7
              ? '合格'
              : '不合格'}
            {' '}
            ({passed} / {results.length})
          </h3>

          {results.map((test) => (
            <div
              key={test.title}
              style={{
                marginTop: '8px',
                padding: '12px 16px',
                background: '#0f172a',
                borderRadius: '8px',
              }}
            >
              <p style={{
                color: test.passed
                  ? '#4ade80'
                  : '#f87171',
              }}>
                {test.title}: {test.passed ? '合格' : '不合格'}
              </p>

              <p>{test.detail}</p>

              <p>
                処理時間: {test.duration.toFixed(2)} ms
              </p>
            </div>
          ))}
        </>
      )}
    </>
  )
}
