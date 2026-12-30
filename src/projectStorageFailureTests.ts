import type { ProjectDocument } from './projectDocument'
import type { StorageTestResult } from './projectStorageTests'

import {
  openProjectDatabase,
  saveProject,
  loadProject,
  loadProjectSnapshot,
  listProjectSnapshots,
  simulateProjectSaveFailure,
  PROJECT_STORE,
} from './projectStorage'

import { createProjectAutosave } from './projectAutosave'

import {
  encodeProjectFile,
  decodeProjectFile,
} from './projectFile'

import { createStorageTestProject } from './storageTestFixture'

export type StorageFailureSummary = {
  results: StorageTestResult[]
  recoveryFile: Uint8Array | null
}

function verify(
  condition: unknown,
  message: string,
): asserts condition {
  if (!condition) throw new Error(message)
}

export async function runStorageFailureTests():
  Promise<StorageFailureSummary> {
  const name =
    `design-studio-failure-test-${crypto.randomUUID()}`

  const db = await openProjectDatabase(name)

  const original = createStorageTestProject()

  const results: StorageTestResult[] = []

  let baseline = original
  let historyBefore = ''

  const recovery: {
    draft: ProjectDocument | null
    file: Uint8Array | null
  } = {
    draft: null,
    file: null,
  }

  function version(name: string) {
    const document = structuredClone(original)

    document.name = name

    document.timestamps.updatedAt =
      new Date().toISOString()

    return document
  }

  async function test(
    title: string,
    action: () => Promise<string>,
  ) {
    const start = performance.now()

    try {
      results.push({
        title,
        passed: true,
        detail: await action(),
        duration: performance.now() - start,
      })
    } catch (error: unknown) {
      results.push({
        title,
        passed: false,
        detail: error instanceof Error
          ? error.message
          : String(error),
        duration: performance.now() - start,
      })
    }
  }

  async function verifyBaseline() {
    const latest = await loadProject(
      db,
      original.projectId,
    )

    const history = await listProjectSnapshots(
      db,
      original.projectId,
    )

    const first = await loadProjectSnapshot(
      db,
      original.projectId,
      1,
    )

    const failedRevision = await loadProjectSnapshot(
      db,
      original.projectId,
      11,
    )

    verify(
      latest?.revision === 10 &&
      JSON.stringify(latest.document) ===
        JSON.stringify(baseline) &&
      JSON.stringify(history) === historyBefore &&
      first !== null &&
      failedRevision === null,
      '保存失敗前の状態が保護されていません。',
    )
  }

  try {
    await test('正常な10世代の保存', async () => {
      for (let i = 1; i <= 10; i++) {
        baseline = version(`正常データ第${i}世代`)

        await saveProject(
          db,
          baseline,
          i === 1 ? null : i - 1,
        )
      }

      const history = await listProjectSnapshots(
        db,
        original.projectId,
      )

      verify(history.length === 10, '履歴件数が不正です。')

      historyBefore = JSON.stringify(history)

      return '正常な最新データと10世代の履歴を保存。'
    })

    await test('保存途中の中断・ロールバック', async () => {
      let rejected = false

      try {
        await simulateProjectSaveFailure(
          db,
          version('中断されるデータ'),
          10,
          'abort',
        )
      } catch (error: unknown) {
        rejected =
          error instanceof DOMException &&
          error.name === 'AbortError'
      }

      verify(rejected, '保存中断を検出できません。')

      await verifyBaseline()

      return '書き込み・履歴削除を取り消し、全10世代を保護。'
    })

    await test('模擬容量不足からのデータ保護', async () => {
      let rejected = false

      try {
        await simulateProjectSaveFailure(
          db,
          version('容量不足データ'),
          10,
          'quota',
        )
      } catch (error: unknown) {
        rejected =
          error instanceof DOMException &&
          error.name === 'QuotaExceededError'
      }

      verify(rejected, '容量不足を検出できません。')

      await verifyBaseline()

      return '容量不足時のロールバックを確認。'
    })

    await test('自動保存失敗・未保存データ保持', async () => {
      const draft = version('容量不足時の未保存データ')

      const controller = createProjectAutosave(
        db,
        original.projectId,
        {
          initialRevision: 10,
          persist: (database, document, revision) =>
            simulateProjectSaveFailure(
              database,
              document,
              revision,
              'quota',
            ),
        },
      )

      try {
        controller.markDirty(draft)

        let rejected = false

        try {
          await controller.flush()
        } catch (error: unknown) {
          rejected =
            error instanceof DOMException &&
            error.name === 'QuotaExceededError'
        }

        const state = controller.getState()

        recovery.draft = controller.getPendingDocument()

        verify(
          rejected &&
          state.status === 'error' &&
          state.dirty &&
          state.error?.includes('ダウンロード') &&
          JSON.stringify(recovery.draft) ===
            JSON.stringify(draft),
          '自動保存失敗時のデータ保護が不正です。',
        )

        await verifyBaseline()

        return state.error ??
          '容量不足を検出し、未保存データを保持しました。'
      } finally {
        await controller.stop()
      }
    })

    await test('未保存データの専用ファイル退避', async () => {
      const draft = recovery.draft

      verify(draft, '退避対象のデータがありません。')

      const bytes = await encodeProjectFile(draft)

      const restored = await decodeProjectFile(bytes)

      verify(
        JSON.stringify(restored.document) ===
          JSON.stringify(draft),
        '退避ファイルの内容が一致しません。',
      )

      recovery.file = bytes

      return '未保存データを完全一致する専用ファイルへ変換。'
    })

    await test('異常終了後の正常保存', async () => {
      const saved = await saveProject(
        db,
        version('復帰後の正常データ'),
        10,
      )

      const history = await listProjectSnapshots(
        db,
        original.projectId,
      )

      verify(
        saved.revision === 11 &&
        history.map((item) => item.revision).join(',') ===
          '11,10,9,8,7,6,5,4,3,2',
        '正常復帰後の保存状態が不正です。',
      )

      return '正常復帰し、第11世代を保存しました。'
    })

    await test('破損したDBレコードの検出', async () => {
      const another = createStorageTestProject()

      const saved = await saveProject(
        db,
        another,
        null,
      )

      await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction(
          PROJECT_STORE,
          'readwrite',
        )

        transaction.oncomplete = () => resolve()

        transaction.onabort = () =>
          reject(transaction.error)

        transaction.objectStore(PROJECT_STORE).put({
          ...saved,
          document: {
            ...saved.document,
            schemaVersion: 999,
          },
        })
      })

      let rejected = false

      try {
        await loadProject(db, another.projectId)
      } catch {
        rejected = true
      }

      const latest = await loadProject(
        db,
        original.projectId,
      )

      verify(
        rejected &&
        latest?.revision === 11,
        '破損データの検出または分離に失敗しました。',
      )

      return '破損データを拒否し、別プロジェクトを保護。'
    })

    return {
      results,
      recoveryFile: recovery.file,
    }
  } finally {
    db.close()

    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.deleteDatabase(name)

      request.onsuccess = () => resolve()
      request.onerror = () => reject(request.error)
      request.onblocked = () => reject(
        new Error('検証用DBが使用中です。'),
      )
    })
  }
}
