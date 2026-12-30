import { useState } from 'react'

import {
  runProjectStorageTests,
  type StorageTestResult,
} from './projectStorageTests'

export default function ProjectDatabaseTest() {
  const [running, setRunning] = useState(false)

  const [results, setResults] =
    useState<StorageTestResult[] | null>(null)

  const [error, setError] =
    useState<string | null>(null)

  async function runTests() {
    setRunning(true)
    setResults(null)
    setError(null)

    try {
      setResults(await runProjectStorageTests())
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

  const passedCount =
    results?.filter((result) => result.passed)
      .length ?? 0

  const allPassed =
    results?.length === 9 &&
    passedCount === 9

  return (
    <>
      <hr
        style={{
          margin: '24px 0',
          border: 'none',
          borderTop: '1px solid #475569',
        }}
      />

      <h3>IndexedDB保存・復元テスト</h3>

      <p style={{ color: '#94a3b8' }}>
        保存・復元・データ保護・競合検出の9項目を検証
      </p>

      <button
        onClick={() => void runTests()}
        disabled={running}
        style={{
          padding: '12px 24px',
          background: '#2563eb',
          color: '#ffffff',
          border: 'none',
          borderRadius: '8px',
          cursor: 'pointer',
          opacity: running ? 0.5 : 1,
        }}
      >
        {running
          ? '保存・復元テスト実行中...'
          : 'IndexedDBテストを実行する'}
      </button>

      {error && (
        <p style={{ color: '#f87171' }}>
          {error}
        </p>
      )}

      {results && (
        <>
          <h3 style={{
            color: allPassed
              ? '#4ade80'
              : '#f87171',
          }}>
            総合判定: {allPassed ? '合格' : '不合格'}
            {' '}
            ({passedCount} / {results.length})
          </h3>

          {results.map((test) => (
            <div
              key={test.title}
              style={{
                marginTop: '12px',
                padding: '16px',
                background: '#0f172a',
                borderRadius: '8px',
              }}
            >
              <h4 style={{
                marginTop: 0,
                color: test.passed
                  ? '#4ade80'
                  : '#f87171',
              }}>
                {test.title}:
                {' '}
                {test.passed ? '合格' : '不合格'}
              </h4>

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
