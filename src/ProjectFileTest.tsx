import { useState } from 'react'

import type { ProjectDocument } from './projectDocument'

import {
  encodeProjectFile,
  decodeProjectFile,
  PROJECT_FILE_EXTENSION,
  type DecodedProjectFile,
} from './projectFile'

import { MAX_ARCHIVE_BYTES } from './projectZipContainer'

import {
  runProjectFileTests,
  type ProjectFileTestSummary,
} from './projectFileTests'

import { createStorageTestProject } from './storageTestFixture'

const buttonStyle = {
  padding: '12px 18px',
  background: '#2563eb',
  color: '#ffffff',
  border: 'none',
  borderRadius: '8px',
  cursor: 'pointer',
}

export default function ProjectFileTest() {
  const [busy, setBusy] = useState(false)

  const [summary, setSummary] =
    useState<ProjectFileTestSummary | null>(null)

  const [exported, setExported] =
    useState<ProjectDocument | null>(null)

  const [imported, setImported] =
    useState<DecodedProjectFile | null>(null)

  const [message, setMessage] = useState('')

  const [failed, setFailed] = useState(false)

  async function execute(
    action: () => Promise<void>,
  ) {
    setBusy(true)
    setMessage('')
    setFailed(false)

    try {
      await action()
    } catch (error: unknown) {
      setFailed(true)

      setMessage(
        error instanceof Error
          ? error.message
          : String(error),
      )
    } finally {
      setBusy(false)
    }
  }

  function runTests() {
    setSummary(null)

    void execute(async () => {
      setSummary(await runProjectFileTests())
    })
  }

  function downloadFile() {
    void execute(async () => {
      const project = createStorageTestProject()

      const bytes = await encodeProjectFile(project)

      const blob = new Blob(
        [new Uint8Array(bytes)],
        { type: 'application/zip' },
      )

      const url = URL.createObjectURL(blob)

      const link = document.createElement('a')

      link.href = url
      link.download =
        `design-studio-test${PROJECT_FILE_EXTENSION}`

      document.body.appendChild(link)

      try {
        link.click()
      } finally {
        link.remove()

        window.setTimeout(() => {
          URL.revokeObjectURL(url)
        }, 1000)
      }

      setExported(project)

      setMessage(
        `ファイルの出力処理が完了しました。容量: ${bytes.length} bytes`,
      )
    })
  }

  function uploadFile(file: File) {
    void execute(async () => {
      if (
        !file.name.toLowerCase().endsWith(
          PROJECT_FILE_EXTENSION,
        )
      ) {
        throw new Error(
          '.dstudioファイルを選択してください。',
        )
      }

      if (
        file.size === 0 ||
        file.size > MAX_ARCHIVE_BYTES
      ) {
        throw new Error(
          'ファイル容量が許容範囲外です。',
        )
      }

      const bytes = new Uint8Array(
        await file.arrayBuffer(),
      )

      const decoded = await decodeProjectFile(bytes)

      setImported(decoded)

      setMessage('専用ファイルを正常に読み込みました。')
    })
  }

  const passedCount =
    summary?.results.filter((result) => result.passed)
      .length ?? 0

  const allPassed =
    summary?.results.length === 16 &&
    passedCount === 16

  return (
    <>
      <hr style={{
        margin: '24px 0',
        border: 'none',
        borderTop: '1px solid #475569',
      }}/>

      <h3>専用ファイル .dstudio 検証</h3>

      <button
        onClick={runTests}
        disabled={busy}
        style={buttonStyle}
      >
        {busy
          ? '処理中...'
          : '専用ファイルテストを実行する'}
      </button>

      {summary && (
        <>
          <h3 style={{
            color: allPassed
              ? '#4ade80'
              : '#f87171',
          }}>
            総合判定: {allPassed ? '合格' : '不合格'}
            {' '}
            ({passedCount} / {summary.results.length})
          </h3>

          <p>
            検証ファイル容量: {summary.archiveBytes} bytes
          </p>

          {summary.results.map((test) => (
            <div
              key={test.title}
              style={{
                background: '#0f172a',
                padding: '12px 16px',
                borderRadius: '8px',
                marginTop: '8px',
              }}
            >
              <p style={{
                color: test.passed
                  ? '#4ade80'
                  : '#f87171',
              }}>
                {test.title}:
                {' '}
                {test.passed ? '合格' : '不合格'}
              </p>

              <p>{test.detail}</p>
            </div>
          ))}
        </>
      )}

      <h3>ファイル入出力テスト</h3>

      <button
        onClick={downloadFile}
        disabled={busy}
        style={buttonStyle}
      >
        .dstudioファイルをダウンロード
      </button>

      <p>保存したファイルを読み込む</p>

      <input
        type="file"
        accept=".dstudio"
        disabled={busy}
        onChange={(event) => {
          const file = event.target.files?.[0]

          event.target.value = ''

          if (file) {
            uploadFile(file)
          }
        }}
      />

      {message && (
        <p style={{
          color: failed ? '#f87171' : '#4ade80',
        }}>
          {message}
        </p>
      )}

      {imported && (
        <div style={{
          background: '#0f172a',
          padding: '16px',
          borderRadius: '8px',
          marginTop: '16px',
        }}>
          <h4>読み込んだプロジェクト</h4>

          <p>名称: {imported.document.name}</p>

          <p>プロジェクトID: {imported.document.projectId}</p>

          <p>
            スキーマ: {imported.document.schemaVersion}
          </p>

          <p>
            作成版: {imported.manifest.appVersion}
          </p>

          <p>
            スケッチ数: {imported.document.sketches.length}
          </p>

          <p>
            操作記録数:
            {' '}
            {imported.document.operationHistory.length}
          </p>

          <p>SHA-256検証: 合格</p>

          {exported && (
            <p>
              直近の出力データとの比較:
              {' '}
              {JSON.stringify(exported) ===
                JSON.stringify(imported.document)
                ? '完全一致'
                : '別のデータ'}
            </p>
          )}
        </div>
      )}
    </>
  )
}
