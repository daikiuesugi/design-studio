import type { ProjectDocument } from './projectDocument'

import {
  openProjectDatabase,
  saveProject,
  loadProject,
  ProjectConflictError,
} from './projectStorage'

import { createStorageTestProject } from './storageTestFixture'

export type StorageTestResult = {
  title: string
  passed: boolean
  detail: string
  duration: number
}

function verify(
  condition: unknown,
  message: string,
): asserts condition {
  if (!condition) {
    throw new Error(message)
  }
}

function sameDocument(
  a: ProjectDocument,
  b: ProjectDocument,
): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

function createEditedProject(
  source: ProjectDocument,
): ProjectDocument {
  const project = structuredClone(source)

  project.name = '保存検証プロジェクト・更新'
  project.settings.decimalPlaces = 4

  const timestamp = new Date().toISOString()

  project.timestamps.updatedAt = timestamp

  for (const sketch of project.sketches) {
    for (const point of sketch.document.points) {
      point.x = point.x === 40 ? 60 : point.x
      point.y = point.y === 30 ? 45 : point.y
    }

    for (const constraint of sketch.document.constraints) {
      if (constraint.kind === 'distance-x') {
        constraint.value = 60
      }

      if (constraint.kind === 'distance-y') {
        constraint.value = 45
      }
    }

    project.operationHistory.push({
      id: crypto.randomUUID(),
      kind: 'update-sketch',
      timestamp,
      sketchId: sketch.id,
    })
  }

  return project
}

function deleteTestDatabase(
  name: string,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name)

    request.onsuccess = () => resolve()

    request.onerror = () => reject(
      request.error ??
      new Error('検証用DBの削除に失敗しました。'),
    )

    request.onblocked = () => reject(
      new Error('検証用DBが使用中です。'),
    )
  })
}

export async function runProjectStorageTests():
  Promise<StorageTestResult[]> {
  const results: StorageTestResult[] = []

  const databaseName =
    `design-studio-storage-test-${crypto.randomUUID()}`

  const project = createStorageTestProject()
  const edited = createEditedProject(project)

  let expected = edited
  let expectedRevision = 2

  let db = await openProjectDatabase(databaseName)

  const connections: {
    second: IDBDatabase | null
  } = {
    second: null,
  }

  async function test(
    title: string,
    operation: () => Promise<string>,
  ) {
    const start = performance.now()

    try {
      const detail = await operation()

      results.push({
        title,
        passed: true,
        detail,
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
    await test('未保存データの読み込み', async () => {
      const loaded = await loadProject(
        db,
        project.projectId,
      )

      verify(loaded === null, '未保存判定が不正です。')

      return '未保存データはnullを返しました。'
    })

    await test('新規プロジェクトの保存', async () => {
      const original = JSON.stringify(project)

      const saved = await saveProject(
        db,
        project,
        null,
      )

      verify(saved.revision === 1, '初期世代が不正です。')

      verify(
        original === JSON.stringify(project),
        '元データが変更されました。',
      )

      return '第1世代の保存が完了しました。'
    })

    await test('保存データの完全復元', async () => {
      const loaded = await loadProject(
        db,
        project.projectId,
      )

      verify(loaded, 'データが存在しません。')

      verify(
        sameDocument(loaded.document, project),
        'プロジェクトの内容が一致しません。',
      )

      return 'ID・座標・拘束・履歴・設定が一致しました。'
    })

    await test('読込データの独立性', async () => {
      const loaded = await loadProject(
        db,
        project.projectId,
      )

      verify(loaded, 'データが存在しません。')

      loaded.document.name = '一時的な変更'

      const restored = await loadProject(
        db,
        project.projectId,
      )

      verify(restored, '再読込に失敗しました。')

      verify(
        sameDocument(restored.document, project),
        '未保存の変更がDBに反映されました。',
      )

      return '未保存の変更はDBに影響しません。'
    })

    await test('寸法変更後の再保存', async () => {
      const saved = await saveProject(
        db,
        edited,
        1,
      )

      verify(saved.revision === 2, '更新世代が不正です。')

      const loaded = await loadProject(
        db,
        project.projectId,
      )

      verify(
        loaded &&
        sameDocument(loaded.document, edited),
        '変更後のデータが一致しません。',
      )

      return '60×45mmの第2世代を保存しました。'
    })

    await test('古い世代からの保存拒否', async () => {
      let rejected = false

      try {
        await saveProject(db, project, 1)
      } catch (error: unknown) {
        rejected = error instanceof ProjectConflictError
      }

      verify(rejected, '競合を検出できませんでした。')

      const loaded = await loadProject(
        db,
        project.projectId,
      )

      verify(
        loaded?.revision === 2 &&
        sameDocument(loaded.document, edited),
        '最新データが保護されていません。',
      )

      return '古い世代の上書きを拒否しました。'
    })

    await test('不正データの保存拒否', async () => {
      const invalid = structuredClone(edited)

      invalid.settings.decimalPlaces = -1

      let rejected = false

      try {
        await saveProject(db, invalid, 2)
      } catch {
        rejected = true
      }

      verify(rejected, '不正データを保存しました。')

      const loaded = await loadProject(
        db,
        project.projectId,
      )

      verify(
        loaded?.revision === 2 &&
        sameDocument(loaded.document, edited),
        '正常な保存データが変更されました。',
      )

      return '不正データを拒否し、第2世代を維持しました。'
    })

    await test('同時保存の競合検出', async () => {
      const second = await openProjectDatabase(
        databaseName,
      )

      connections.second = second

      const candidateA = {
        ...edited,
        name: '接続Aからの更新',
      }

      const candidateB = {
        ...edited,
        name: '接続Bからの更新',
      }

      const outcomes = await Promise.allSettled([
        saveProject(db, candidateA, 2),
        saveProject(second, candidateB, 2),
      ])

      const successes = outcomes.filter(
        (result) => result.status === 'fulfilled',
      )

      const failures = outcomes.filter(
        (result) => result.status === 'rejected',
      )

      verify(
        successes.length === 1 &&
        failures.length === 1,
        '両方の保存が成功、または両方失敗しました。',
      )

      const success = successes[0]
      const failure = failures[0]

      verify(
        success?.status === 'fulfilled' &&
        failure?.status === 'rejected' &&
        failure.reason instanceof ProjectConflictError,
        '競合判定が不正です。',
      )

      expected = success.value.document
      expectedRevision = 3

      const loaded = await loadProject(
        db,
        project.projectId,
      )

      verify(
        loaded?.revision === expectedRevision &&
        sameDocument(loaded.document, expected),
        '競合後の保存データが不正です。',
      )

      return '1件のみ保存成功、もう1件は競合で拒否。'
    })

    await test('DB再接続後の復元', async () => {
      connections.second?.close()
      connections.second = null

      db.close()

      db = await openProjectDatabase(databaseName)

      const restored = await loadProject(
        db,
        project.projectId,
      )

      verify(
        restored?.revision === expectedRevision &&
        sameDocument(restored.document, expected),
        '再接続後のデータが一致しません。',
      )

      return `第${expectedRevision}世代を正常に復元しました。`
    })

    return results
  } finally {
    connections.second?.close()
    db.close()

    await deleteTestDatabase(databaseName)
  }
}
