import type { ProjectDocument } from './projectDocument'
import type { StorageTestResult } from './projectStorageTests'

import {
  openProjectDatabase,
  saveProject,
  loadProject,
  listProjectSnapshots,
  loadProjectSnapshot,
  restoreProjectSnapshot,
  ProjectConflictError,
} from './projectStorage'

import { createStorageTestProject } from './storageTestFixture'

function verify(
  condition: unknown,
  message: string,
): asserts condition {
  if (!condition) throw new Error(message)
}

function equal(
  a: ProjectDocument,
  b: ProjectDocument,
): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

export async function runSnapshotTests():
  Promise<StorageTestResult[]> {
  const results: StorageTestResult[] = []

  const name =
    `design-studio-snapshot-test-${crypto.randomUUID()}`

  const project = createStorageTestProject()

  const expected = new Map<number, ProjectDocument>()

  let db = await openProjectDatabase(name)

  async function test(
    title: string,
    operation: () => Promise<string>,
  ) {
    const start = performance.now()

    try {
      results.push({
        title,
        passed: true,
        detail: await operation(),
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
    await test('12世代の連続保存', async () => {
      for (let revision = 1; revision <= 12; revision++) {
        const document = structuredClone(project)

        document.name = `履歴検証・第${revision}世代`

        document.timestamps.updatedAt =
          new Date().toISOString()

        document.settings.decimalPlaces = revision % 7

        const saved = await saveProject(
          db,
          document,
          revision === 1 ? null : revision - 1,
        )

        verify(
          saved.revision === revision,
          '保存世代が一致しません。',
        )

        expected.set(revision, document)
      }

      return '第1〜12世代を正常に保存しました。'
    })

    await test('最大10世代の保持', async () => {
      const history = await listProjectSnapshots(
        db,
        project.projectId,
      )

      verify(
        history.map((item) => item.revision).join(',') ===
        '12,11,10,9,8,7,6,5,4,3',
        '保存履歴の件数または順序が不正です。',
      )

      return '第3〜12世代の10件を保持しています。'
    })

    await test('容量管理による古い履歴削除', async () => {
      const first = await loadProjectSnapshot(
        db,
        project.projectId,
        1,
      )

      const second = await loadProjectSnapshot(
        db,
        project.projectId,
        2,
      )

      verify(
        first === null && second === null,
        '古い履歴が削除されていません。',
      )

      return '第1・第2世代を正常に削除しました。'
    })

    await test('過去の保存履歴の完全復元', async () => {
      const snapshot = await loadProjectSnapshot(
        db,
        project.projectId,
        5,
      )

      const original = expected.get(5)

      verify(
        snapshot &&
        original &&
        equal(snapshot.document, original),
        '保存履歴の内容が一致しません。',
      )

      return '第5世代の全データが一致しました。'
    })

    await test('過去データを新しい世代として復元', async () => {
      const restored = await restoreProjectSnapshot(
        db,
        project.projectId,
        5,
        12,
      )

      const original = expected.get(5)

      verify(
        restored.revision === 13 &&
        original &&
        equal(restored.document, original),
        '復元処理が不正です。',
      )

      const latest = await loadProject(
        db,
        project.projectId,
      )

      const history = await listProjectSnapshots(
        db,
        project.projectId,
      )

      verify(
        latest?.revision === 13 &&
        equal(latest.document, original) &&
        history.map((item) => item.revision).join(',') ===
          '13,12,11,10,9,8,7,6,5,4',
        '復元後の保存状態が不正です。',
      )

      return '第5世代を第13世代として保存しました。'
    })

    await test('競合時の履歴復元拒否', async () => {
      let rejected = false

      try {
        await restoreProjectSnapshot(
          db,
          project.projectId,
          5,
          12,
        )
      } catch (error: unknown) {
        rejected = error instanceof ProjectConflictError
      }

      const latest = await loadProject(
        db,
        project.projectId,
      )

      const history = await listProjectSnapshots(
        db,
        project.projectId,
      )

      verify(
        rejected &&
        latest?.revision === 13 &&
        history.length === 10 &&
        history[0]?.revision === 13,
        '競合後の最新データが保護されていません。',
      )

      return '古い保存世代からの復元を拒否しました。'
    })

    await test('プロジェクトごとの履歴管理', async () => {
      const another = createStorageTestProject()

      await saveProject(db, another, null)

      const firstHistory = await listProjectSnapshots(
        db,
        project.projectId,
      )

      const secondHistory = await listProjectSnapshots(
        db,
        another.projectId,
      )

      verify(
        firstHistory.length === 10 &&
        secondHistory.length === 1 &&
        secondHistory[0]?.projectId === another.projectId,
        'プロジェクト間で履歴が混在しています。',
      )

      return '異なるプロジェクトの履歴を分離しました。'
    })

    await test('再接続後の履歴復元', async () => {
      db.close()

      db = await openProjectDatabase(name)

      const latest = await loadProject(
        db,
        project.projectId,
      )

      const history = await listProjectSnapshots(
        db,
        project.projectId,
      )

      const original = expected.get(5)

      verify(
        latest?.revision === 13 &&
        original &&
        equal(latest.document, original) &&
        history.length === 10,
        '再接続後の履歴が不正です。',
      )

      return '最新データと10世代の履歴を復元しました。'
    })

    return results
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
