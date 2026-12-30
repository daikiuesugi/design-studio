import type { StorageTestResult } from './projectStorageTests'

import {
  createProjectAutosave,
  DEFAULT_AUTOSAVE_INTERVAL_MS,
  AUTOSAVE_INTERVAL_OPTIONS,
} from './projectAutosave'

import {
  openProjectDatabase,
  loadProject,
  saveProject,
  ProjectConflictError,
} from './projectStorage'

import { createStorageTestProject } from './storageTestFixture'

function verify(
  condition: unknown,
  message: string,
): asserts condition {
  if (!condition) throw new Error(message)
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

export async function runAutosaveTests():
  Promise<StorageTestResult[]> {
  const results: StorageTestResult[] = []

  const name =
    `design-studio-autosave-test-${crypto.randomUUID()}`

  const db = await openProjectDatabase(name)

  const original = createStorageTestProject()

  const controller = createProjectAutosave(
    db,
    original.projectId,
    { intervalMs: 150 },
  )

  function version(name: string) {
    const project = structuredClone(original)

    project.name = name

    project.timestamps.updatedAt =
      new Date().toISOString()

    return project
  }

  async function waitSaved(revision: number) {
    const start = performance.now()

    while (performance.now() - start < 5000) {
      const state = controller.getState()

      if (state.status === 'error') {
        throw new Error(
          state.error ?? '自動保存に失敗しました。',
        )
      }

      if (
        state.status === 'saved' &&
        state.revision === revision &&
        !state.dirty
      ) {
        return
      }

      await delay(20)
    }

    throw new Error('自動保存の待機時間を超過しました。')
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

  try {
    await test('自動保存間隔と初回保存', async () => {
      verify(
        DEFAULT_AUTOSAVE_INTERVAL_MS === 60000 &&
        AUTOSAVE_INTERVAL_OPTIONS.join(',') ===
          '15,30,60,120,300',
        '既定の保存設定が不正です。',
      )

      controller.markDirty(version('初回保存'))

      verify(
        controller.getState().status === 'dirty',
        '変更状態を検出できません。',
      )

      await waitSaved(1)

      const saved = await loadProject(
        db,
        original.projectId,
      )

      verify(
        saved?.revision === 1 &&
        saved.document.name === '初回保存',
        '自動保存結果が不正です。',
      )

      return '既定60秒を確認。短縮間隔で自動保存成功。'
    })

    await test('変更がない場合の保存抑制', async () => {
      const result = await controller.flush()

      await delay(200)

      const saved = await loadProject(
        db,
        original.projectId,
      )

      verify(
        result === null &&
        saved?.revision === 1,
        '未変更データが再保存されました。',
      )

      return '変更がない場合は保存世代を更新しません。'
    })

    await test('複数編集の最新状態保存', async () => {
      controller.markDirty(version('編集中A'))
      controller.markDirty(version('編集中B'))

      await waitSaved(2)

      const saved = await loadProject(
        db,
        original.projectId,
      )

      verify(
        saved?.revision === 2 &&
        saved.document.name === '編集中B',
        '最新の編集が保存されていません。',
      )

      return '保存前の複数編集を最新状態にまとめました。'
    })

    await test('保存中の追加編集保護', async () => {
      controller.setIntervalMs(60000)

      controller.markDirty(version('保存中A'))

      const saving = controller.flush()

      controller.markDirty(version('保存中B'))

      await saving

      const saved = await loadProject(
        db,
        original.projectId,
      )

      verify(
        saved?.revision === 4 &&
        saved.document.name === '保存中B' &&
        !controller.getState().dirty,
        '保存中の追加編集が失われました。',
      )

      return '保存中に追加した編集も第4世代に保存しました。'
    })

    await test('保存間隔の変更', async () => {
      controller.markDirty(version('間隔変更'))

      controller.setIntervalMs(80)

      await waitSaved(5)

      const saved = await loadProject(
        db,
        original.projectId,
      )

      verify(
        saved?.revision === 5 &&
        saved.document.name === '間隔変更',
        '変更後の間隔で保存されませんでした。',
      )

      return '保存タイマーの再設定に成功しました。'
    })

    await test('競合検出と未保存データ保護', async () => {
      await saveProject(
        db,
        version('別接続の更新'),
        5,
      )

      const pending = version('未保存の編集')

      controller.markDirty(pending)

      let rejected = false

      try {
        await controller.flush()
      } catch (error: unknown) {
        rejected = error instanceof ProjectConflictError
      }

      await delay(200)

      const state = controller.getState()

      const latest = await loadProject(
        db,
        original.projectId,
      )

      verify(
        rejected &&
        state.status === 'error' &&
        state.dirty &&
        JSON.stringify(controller.getPendingDocument()) ===
          JSON.stringify(pending) &&
        latest?.revision === 6 &&
        latest.document.name === '別接続の更新',
        '競合時のデータ保護に失敗しました。',
      )

      return '上書きを拒否し、未保存の編集も保持しました。'
    })

    await test('自動保存停止処理', async () => {
      const second = createProjectAutosave(
        db,
        original.projectId,
        {
          initialRevision: 6,
          intervalMs: 100,
        },
      )

      try {
        second.markDirty(version('停止直前の編集'))

        await second.stop()

        await delay(200)

        const latest = await loadProject(
          db,
          original.projectId,
        )

        verify(
          second.getState().status === 'stopped' &&
          second.getPendingDocument()?.name === '停止直前の編集' &&
          latest?.revision === 6,
          '停止後の自動保存制御が不正です。',
        )

        return 'タイマーを停止し、保存済みデータを保護しました。'
      } finally {
        await second.stop()
      }
    })

    return results
  } finally {
    await controller.stop()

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
