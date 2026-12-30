import ProjectOfflineTest from './ProjectOfflineTest'
import ProjectStorageFailureTest from './ProjectStorageFailureTest'
import ProjectAutosaveTest from './ProjectAutosaveTest'
import ProjectSnapshotTest from './ProjectSnapshotTest'
import ProjectFileTest from './ProjectFileTest'
import ProjectPersistenceTest from './ProjectPersistenceTest'
import ProjectDatabaseTest from './ProjectDatabaseTest'
import { useState } from 'react'

import {
  runProjectValidationTests,
  type ProjectValidationTestResult,
} from './projectValidationTests'

export default function ProjectStorageTest() {
  const [results, setResults] =
    useState<ProjectValidationTestResult[] | null>(null)

  const [duration, setDuration] = useState(0)

  const [error, setError] =
    useState<string | null>(null)

  function runTests() {
    setError(null)
    setResults(null)

    const start = performance.now()

    try {
      const output = runProjectValidationTests()

      setResults(output)
      setDuration(performance.now() - start)
    } catch (cause: unknown) {
      setError(
        cause instanceof Error
          ? cause.message
          : String(cause),
      )
    }
  }

  const passedCount =
    results?.filter((result) => result.passed)
      .length ?? 0

  const allPassed =
    results?.length === 14 &&
    passedCount === 14

  return (
    <section
      style={{
        marginTop: '24px',
        padding: '20px',
        background: '#1e293b',
        borderRadius: '8px',
      }}
    >
      <h2>プロジェクト保存・復元検証</h2>

      <p style={{ color: '#94a3b8' }}>
        Phase 00.9 - Storage / Offline
      </p>

      <ProjectOfflineTest />

      <h3>保存データ整合性テスト</h3>

      <p style={{ color: '#94a3b8' }}>
        正常データ3件・異常データ11件を検証
      </p>

      <button
        onClick={runTests}
        style={{
          padding: '12px 24px',
          background: '#2563eb',
          color: '#ffffff',
          border: 'none',
          borderRadius: '8px',
          cursor: 'pointer',
        }}
      >
        データ整合性テストを実行する
      </button>

      {error && (
        <p style={{ color: '#f87171' }}>
          {error}
        </p>
      )}

      {results && (
        <>
          <h3
            style={{
              color: allPassed
                ? '#4ade80'
                : '#f87171',
            }}
          >
            総合判定: {allPassed ? '合格' : '不合格'}
            {' '}
            ({passedCount} / {results.length})
          </h3>

          <p>
            全体処理時間: {duration.toFixed(2)} ms
          </p>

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

              <p>
                期待結果:
                {' '}
                {test.expectedAccepted ? '受理' : '拒否'}
              </p>

              <p>
                実際の結果:
                {' '}
                {test.accepted ? '受理' : '拒否'}
              </p>

              <p>
                元データの保護:
                {' '}
                {test.inputUnchanged ? '正常' : '異常'}
              </p>

              {test.error && (
                <p style={{ color: '#94a3b8' }}>
                  検出内容: {test.error}
                </p>
              )}
            </div>
          ))}
        </>
      )}
      <ProjectDatabaseTest />
      <ProjectPersistenceTest />
      <ProjectFileTest />
      <ProjectSnapshotTest />
      <ProjectAutosaveTest />
      <ProjectStorageFailureTest />
    </section>
  )
}
