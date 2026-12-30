import { useState } from 'react'

import {
  openProjectDatabase,
  saveProject,
  loadProject,
  type StoredProject,
} from './projectStorage'

import { createStorageTestProject } from './storageTestFixture'

const DATABASE_NAME =
  'design-studio-phase-00.9-persistence-test'

const PROJECT_ID =
  'phase-00.9-persistence-test'

type Action = 'create' | 'load' | 'update'

export default function ProjectPersistenceTest() {
  const [record, setRecord] =
    useState<StoredProject | null>(null)

  const [busy, setBusy] = useState(false)

  const [message, setMessage] = useState('')

  const [failed, setFailed] = useState(false)

  async function run(action: Action) {
    setBusy(true)
    setMessage('')
    setFailed(false)

    let db: IDBDatabase | null = null

    try {
      db = await openProjectDatabase(DATABASE_NAME)

      if (action === 'create') {
        const project = createStorageTestProject()

        project.projectId = PROJECT_ID

        const saved = await saveProject(
          db,
          project,
          null,
        )

        setRecord(saved)
        setMessage('新規保存が完了しました。')
      } else if (action === 'load') {
        const loaded = await loadProject(
          db,
          PROJECT_ID,
        )

        setRecord(loaded)

        setMessage(
          loaded
            ? '保存データを正常に復元しました。'
            : 'まだ保存データがありません。',
        )
      } else if (record) {
        const project = structuredClone(
          record.document,
        )

        project.name =
          `保存検証プロジェクト・第${record.revision + 1}世代`

        project.settings.decimalPlaces =
          (project.settings.decimalPlaces + 1) % 7

        project.timestamps.updatedAt =
          new Date().toISOString()

        const saved = await saveProject(
          db,
          project,
          record.revision,
        )

        setRecord(saved)
        setMessage('更新保存が完了しました。')
      }
    } catch (error: unknown) {
      setFailed(true)

      setMessage(
        error instanceof Error
          ? error.message
          : String(error),
      )
    } finally {
      db?.close()
      setBusy(false)
    }
  }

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
      <hr
        style={{
          margin: '24px 0',
          border: 'none',
          borderTop: '1px solid #475569',
        }}
      />

      <h3>データ永続化・別タブ競合テスト</h3>

      <p style={{ color: '#94a3b8' }}>
        検証専用データを保存し、
        ページ再読み込み後の復元を確認
      </p>

      <div style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: '8px',
      }}>
        <button
          onClick={() => void run('create')}
          disabled={busy}
          style={buttonStyle}
        >
          検証データを新規保存
        </button>

        <button
          onClick={() => void run('load')}
          disabled={busy}
          style={buttonStyle}
        >
          保存データを読み込む
        </button>

        <button
          onClick={() => void run('update')}
          disabled={busy || !record}
          style={{
            ...buttonStyle,
            opacity: record ? 1 : 0.5,
          }}
        >
          データを更新保存
        </button>
      </div>

      {message && (
        <p style={{
          color: failed ? '#f87171' : '#4ade80',
        }}>
          {message}
        </p>
      )}

      {record && (
        <div style={{
          marginTop: '16px',
          padding: '16px',
          background: '#0f172a',
          borderRadius: '8px',
        }}>
          <p>プロジェクト名: {record.document.name}</p>

          <p>プロジェクトID: {record.projectId}</p>

          <p>保存世代: {record.revision}</p>

          <p>保存日時: {record.savedAt}</p>

          <p>
            スケッチ数: {record.document.sketches.length}
          </p>

          <p>
            操作記録数:
            {' '}
            {record.document.operationHistory.length}
          </p>

          <p>
            表示精度:
            {' '}
            小数第{record.document.settings.decimalPlaces}位
          </p>
        </div>
      )}
    </>
  )
}
