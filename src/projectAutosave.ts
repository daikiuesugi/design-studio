import type { ProjectDocument } from './projectDocument'

import { validateProjectDocument } from './projectDocumentValidation'

import {
  saveProject,
  describeStorageError,
  type StoredProject,
} from './projectStorage'

export const DEFAULT_AUTOSAVE_INTERVAL_MS = 60000

export const AUTOSAVE_INTERVAL_OPTIONS = [
  15, 30, 60, 120, 300,
] as const

export type AutosaveState = {
  status:
    | 'idle'
    | 'dirty'
    | 'saving'
    | 'saved'
    | 'error'
    | 'stopped'

  revision: number | null
  dirty: boolean
  lastSavedAt: string | null
  error: string | null
}

type AutosaveOptions = {
  initialRevision?: number | null
  initialSavedAt?: string | null
  intervalMs?: number
  persist?: typeof saveProject
  onChange?: (state: AutosaveState) => void
}

function validateInterval(value: number) {
  if (
    !Number.isSafeInteger(value) ||
    value < 1 ||
    value > 300000
  ) {
    throw new Error('自動保存間隔が不正です。')
  }
}

export function createProjectAutosave(
  db: IDBDatabase,
  projectId: string,
  options: AutosaveOptions = {},
) {
  let intervalMs =
    options.intervalMs ?? DEFAULT_AUTOSAVE_INTERVAL_MS

  validateInterval(intervalMs)

  const persist = options.persist ?? saveProject

  let revision =
    options.initialRevision ?? null

  let lastSavedAt =
    options.initialSavedAt ?? null

  let pending: ProjectDocument | null = null

  let timer: number | null = null

  let inFlight:
    Promise<StoredProject | null> | null = null

  let stopped = false
  let blocked = false

  let lastError: unknown = null

  function getState(): AutosaveState {
    const status: AutosaveState['status'] =
      stopped
        ? 'stopped'
        : blocked
          ? 'error'
          : inFlight
            ? 'saving'
            : pending
              ? 'dirty'
              : lastSavedAt
                ? 'saved'
                : 'idle'

    return {
      status,
      revision,
      dirty: pending !== null,
      lastSavedAt,
      error: lastError === null
        ? null
        : describeStorageError(lastError),
    }
  }

  function notify() {
    try {
      options.onChange?.(getState())
    } catch {
      // 表示側の失敗が保存処理へ影響しないようにする
    }
  }

  function clearTimer() {
    if (timer !== null) {
      window.clearTimeout(timer)
      timer = null
    }
  }

  function schedule() {
    if (
      stopped ||
      blocked ||
      inFlight ||
      !pending ||
      timer !== null
    ) {
      return
    }

    timer = window.setTimeout(() => {
      timer = null

      void flush().catch(() => {
        // エラー状態はコントローラー内で保持する
      })
    }, intervalMs)
  }

  function markDirty(project: ProjectDocument) {
    if (stopped) {
      throw new Error('自動保存は停止しています。')
    }

    const snapshot = structuredClone(project)

    validateProjectDocument(snapshot)

    if (snapshot.projectId !== projectId) {
      throw new Error('自動保存対象のIDが一致しません。')
    }

    pending = snapshot

    notify()
    schedule()
  }

  function flush(): Promise<StoredProject | null> {
    if (stopped) {
      return Promise.reject(
        new Error('自動保存は停止しています。'),
      )
    }

    if (blocked) {
      return Promise.reject(
        lastError ??
        new Error('自動保存が停止しました。'),
      )
    }

    if (inFlight) return inFlight

    if (!pending) return Promise.resolve(null)

    clearTimer()

    const task = (async () => {
      let saved: StoredProject | null = null

      while (!stopped && pending) {
        const document: ProjectDocument = pending

        saved = await persist(
          db,
          document,
          revision,
        )

        revision = saved.revision
        lastSavedAt = saved.savedAt

        if (pending === document) {
          pending = null
        }
      }

      return saved
    })()
      .catch((error: unknown) => {
        blocked = true
        lastError = error

        throw error
      })
      .finally(() => {
        inFlight = null

        notify()
        schedule()
      })

    inFlight = task

    notify()

    return task
  }

  function setIntervalMs(value: number) {
    validateInterval(value)

    intervalMs = value

    clearTimer()
    schedule()
  }

  function getPendingDocument():
    ProjectDocument | null {
    return pending
      ? structuredClone(pending)
      : null
  }

  async function stop(): Promise<void> {
    stopped = true

    clearTimer()
    notify()

    if (inFlight) {
      try {
        await inFlight
      } catch {
        // 保存失敗情報は保持する
      }
    }
  }

  return {
    getState,
    markDirty,
    flush,
    setIntervalMs,
    getPendingDocument,
    stop,
  }
}
