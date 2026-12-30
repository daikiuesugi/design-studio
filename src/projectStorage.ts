import type { ProjectDocument } from './projectDocument'
import { validateProjectDocument } from './projectDocumentValidation'

export const DATABASE_NAME = 'design-studio'
export const DATABASE_VERSION = 1

export const PROJECT_STORE = 'projects'
export const SNAPSHOT_STORE = 'snapshots'
export const SNAPSHOT_LIMIT = 10

export type StoredProject = {
  projectId: string
  revision: number
  savedAt: string
  document: ProjectDocument
}

export class ProjectConflictError extends Error {
  constructor() {
    super(
      '保存データが変更されています。再読み込みしてください。',
    )

    this.name = 'ProjectConflictError'
  }
}

export function openProjectDatabase(
  name = DATABASE_NAME,
): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(
      name,
      DATABASE_VERSION,
    )

    let blocked = false

    request.onupgradeneeded = () => {
      const db = request.result

      if (!db.objectStoreNames.contains(PROJECT_STORE)) {
        db.createObjectStore(PROJECT_STORE, {
          keyPath: 'projectId',
        })
      }

      if (!db.objectStoreNames.contains(SNAPSHOT_STORE)) {
        const snapshots = db.createObjectStore(
          SNAPSHOT_STORE,
          { keyPath: ['projectId', 'revision'] },
        )

        snapshots.createIndex(
          'projectId',
          'projectId',
        )
      }
    }

    request.onblocked = () => {
      blocked = true

      reject(
        new Error(
          'データベースが別のタブで使用されています。',
        ),
      )
    }

    request.onerror = () => {
      reject(
        request.error ??
        new Error('データベースを開けませんでした。'),
      )
    }

    request.onsuccess = () => {
      const db = request.result

      db.onversionchange = () => db.close()

      if (blocked) {
        db.close()
        return
      }

      resolve(db)
    }
  })
}

function readStoredProject(
  value: unknown,
): StoredProject {
  if (
    typeof value !== 'object' ||
    value === null
  ) {
    throw new Error('保存レコードが不正です。')
  }

  const record = value as Record<string, unknown>

  if (
    typeof record.projectId !== 'string' ||
    typeof record.revision !== 'number' ||
    !Number.isSafeInteger(record.revision) ||
    record.revision < 1 ||
    typeof record.savedAt !== 'string' ||
    !Number.isFinite(Date.parse(record.savedAt))
  ) {
    throw new Error('保存情報が不正です。')
  }

  validateProjectDocument(record.document)

  if (
    record.projectId !== record.document.projectId
  ) {
    throw new Error('保存IDが一致しません。')
  }

  return {
    projectId: record.projectId,
    revision: record.revision,
    savedAt: record.savedAt,
    document: record.document,
  }
}

type SaveFailureMode = 'abort' | 'quota'

async function saveProjectTransaction(
  db: IDBDatabase,
  project: ProjectDocument,
  expectedRevision: number | null,
  failureMode?: SaveFailureMode,
): Promise<StoredProject> {
  const document = structuredClone(project)

  validateProjectDocument(document)

  if (
    expectedRevision !== null &&
    (
      !Number.isSafeInteger(expectedRevision) ||
      expectedRevision < 1
    )
  ) {
    throw new Error('保存世代番号が不正です。')
  }

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      [PROJECT_STORE, SNAPSHOT_STORE],
      'readwrite',
    )

    const store =
      transaction.objectStore(PROJECT_STORE)

    const snapshots =
      transaction.objectStore(SNAPSHOT_STORE)

    let written: StoredProject | null = null
    let failure: unknown = null

    transaction.oncomplete = () => {
      if (written) {
        resolve(written)
      } else {
        reject(new Error('保存結果を取得できません。'))
      }
    }

    transaction.onabort = () => {
      reject(
        failure ??
        transaction.error ??
        new Error('保存処理が中断されました。'),
      )
    }

    const request = store.get(document.projectId)

    request.onerror = () => {
      failure = request.error
    }

    request.onsuccess = () => {
      try {
        const current =
          request.result === undefined
            ? null
            : readStoredProject(request.result)

        if (
          (current?.revision ?? null) !==
          expectedRevision
        ) {
          throw new ProjectConflictError()
        }

        const revision =
          (current?.revision ?? 0) + 1

        if (!Number.isSafeInteger(revision)) {
          throw new Error('保存世代番号が上限を超えました。')
        }

        written = {
          projectId: document.projectId,
          revision,
          savedAt: new Date().toISOString(),
          document,
        }

        const writeRequest = store.put(written)

        writeRequest.onerror = () => {
          failure = writeRequest.error
        }

        if (current) {
          const previousSnapshot =
            snapshots.put(current)

          previousSnapshot.onerror = () => {
            failure = previousSnapshot.error
          }
        }

        const snapshotRequest = snapshots.put(written)

        snapshotRequest.onerror = () => {
          failure = snapshotRequest.error
        }

        const pruneRequest = snapshots
          .index('projectId')
          .openKeyCursor(
            IDBKeyRange.only(document.projectId),
            'prev',
          )

        let retained = 0

        pruneRequest.onerror = () => {
          failure = pruneRequest.error
        }

        pruneRequest.onsuccess = () => {
          try {
            const cursor = pruneRequest.result

            if (!cursor) {
              if (failureMode) {
                failure = new DOMException(
                  failureMode === 'quota'
                    ? '検証用の保存容量不足'
                    : '検証用のトランザクション中断',
                  failureMode === 'quota'
                    ? 'QuotaExceededError'
                    : 'AbortError',
                )

                transaction.abort()
              }

              return
            }

            retained++

            if (retained > SNAPSHOT_LIMIT) {
              const removeRequest =
                snapshots.delete(cursor.primaryKey)

              removeRequest.onerror = () => {
                failure = removeRequest.error
              }
            }

            cursor.continue()
          } catch (error: unknown) {
            failure = error
            transaction.abort()
          }
        }
      } catch (error: unknown) {
        failure = error
        transaction.abort()
      }
    }
  })
}

export function loadProject(
  db: IDBDatabase,
  projectId: string,
): Promise<StoredProject | null> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      PROJECT_STORE,
      'readonly',
    )

    const request = transaction
      .objectStore(PROJECT_STORE)
      .get(projectId)

    transaction.onabort = () => {
      reject(
        transaction.error ??
        request.error ??
        new Error('読み込み処理に失敗しました。'),
      )
    }

    transaction.oncomplete = () => {
      try {
        if (request.result === undefined) {
          resolve(null)
          return
        }

        const record =
          readStoredProject(request.result)

        if (record.projectId !== projectId) {
          throw new Error(
            '読み込み対象のIDが一致しません。',
          )
        }

        resolve(record)
      } catch (error: unknown) {
        reject(error)
      }
    }
  })
}

export type ProjectSnapshotSummary = {
  projectId: string
  revision: number
  savedAt: string
  name: string
}

export function listProjectSnapshots(
  db: IDBDatabase,
  projectId: string,
): Promise<ProjectSnapshotSummary[]> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      SNAPSHOT_STORE,
      'readonly',
    )

    const request = transaction
      .objectStore(SNAPSHOT_STORE)
      .index('projectId')
      .openCursor(
        IDBKeyRange.only(projectId),
        'prev',
      )

    const results: ProjectSnapshotSummary[] = []

    let failure: unknown = null

    request.onerror = () => {
      failure = request.error
    }

    transaction.onabort = () => {
      reject(
        failure ??
        transaction.error ??
        new Error('保存履歴を取得できません。'),
      )
    }

    transaction.oncomplete = () => {
      resolve(results)
    }

    request.onsuccess = () => {
      try {
        const cursor = request.result

        if (!cursor) return

        const record = readStoredProject(cursor.value)

        if (
          record.projectId !== projectId ||
          results.length >= SNAPSHOT_LIMIT
        ) {
          throw new Error('保存履歴が不正です。')
        }

        results.push({
          projectId: record.projectId,
          revision: record.revision,
          savedAt: record.savedAt,
          name: record.document.name,
        })

        cursor.continue()
      } catch (error: unknown) {
        failure = error
        transaction.abort()
      }
    }
  })
}

export function loadProjectSnapshot(
  db: IDBDatabase,
  projectId: string,
  revision: number,
): Promise<StoredProject | null> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      SNAPSHOT_STORE,
      'readonly',
    )

    const request = transaction
      .objectStore(SNAPSHOT_STORE)
      .get([projectId, revision])

    transaction.onabort = () => {
      reject(
        transaction.error ??
        request.error ??
        new Error('保存履歴を読み込めません。'),
      )
    }

    transaction.oncomplete = () => {
      try {
        if (request.result === undefined) {
          resolve(null)
          return
        }

        const record = readStoredProject(
          request.result,
        )

        if (
          record.projectId !== projectId ||
          record.revision !== revision
        ) {
          throw new Error('保存履歴IDが一致しません。')
        }

        resolve(record)
      } catch (error: unknown) {
        reject(error)
      }
    }
  })
}

export async function restoreProjectSnapshot(
  db: IDBDatabase,
  projectId: string,
  snapshotRevision: number,
  expectedRevision: number,
): Promise<StoredProject> {
  const snapshot = await loadProjectSnapshot(
    db,
    projectId,
    snapshotRevision,
  )

  if (!snapshot) {
    throw new Error('指定された保存履歴がありません。')
  }

  return saveProject(
    db,
    snapshot.document,
    expectedRevision,
  )
}


export function saveProject(
  db: IDBDatabase,
  project: ProjectDocument,
  expectedRevision: number | null,
): Promise<StoredProject> {
  return saveProjectTransaction(
    db,
    project,
    expectedRevision,
  )
}

export function simulateProjectSaveFailure(
  db: IDBDatabase,
  project: ProjectDocument,
  expectedRevision: number | null,
  failureMode: SaveFailureMode,
): Promise<StoredProject> {
  if (!db.name.startsWith('design-studio-failure-test-')) {
    return Promise.reject(
      new Error('異常発生テストは検証用DBのみ実行できます。'),
    )
  }

  return saveProjectTransaction(
    db,
    project,
    expectedRevision,
    failureMode,
  )
}

export function describeStorageError(
  error: unknown,
): string {
  if (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    error.name === 'QuotaExceededError'
  ) {
    return '保存容量が不足しています。'
      + '未保存データを.dstudioファイルとして'
      + 'ダウンロードしてください。'
  }

  return error instanceof Error
    ? error.message
    : String(error)
}
