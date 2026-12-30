const BASE = new URL(
  import.meta.env.BASE_URL,
  window.location.origin,
)

const SCRIPT_URL =
  new URL('service-worker.js', BASE).href

export const OFFLINE_SUPPORTED =
  import.meta.env.PROD &&
  window.isSecureContext &&
  'serviceWorker' in navigator

export type OfflineCacheStatus = {
  type: 'OFFLINE_STATUS'
  version: string
  ready: boolean
  cached: number
  expected: number
  totalBytes: number
  missing: string[]
}

export type OfflineInfo = {
  registered: boolean
  controlled: boolean
  waiting: boolean
  installing: boolean
  cache: OfflineCacheStatus | null
}

function queryCache(
  worker: ServiceWorker,
): Promise<OfflineCacheStatus> {
  return new Promise((resolve, reject) => {
    const channel = new MessageChannel()

    const timeout = window.setTimeout(() => {
      channel.port1.close()

      reject(
        new Error('キャッシュ状態の確認がタイムアウトしました。'),
      )
    }, 5000)

    channel.port1.onmessage = (event) => {
      window.clearTimeout(timeout)

      channel.port1.close()

      const data = event.data

      if (data?.type === 'OFFLINE_STATUS') {
        resolve(data as OfflineCacheStatus)
      } else {
        reject(
          new Error(
            data?.message ??
            'キャッシュ状況を取得できません。',
          ),
        )
      }
    }

    try {
      worker.postMessage(
        { type: 'CHECK_OFFLINE_READY' },
        [channel.port2],
      )
    } catch (error) {
      window.clearTimeout(timeout)
      channel.port1.close()

      reject(error)
    }
  })
}

export async function getOfflineInfo():
  Promise<OfflineInfo> {
  const info: OfflineInfo = {
    registered: false,
    controlled: false,
    waiting: false,
    installing: false,
    cache: null,
  }

  if (!OFFLINE_SUPPORTED) return info

  const registration =
    await navigator.serviceWorker.getRegistration(
      BASE.href,
    )

  if (
    !registration ||
    registration.scope !== BASE.href
  ) {
    return info
  }

  info.registered = true

  info.waiting = registration.waiting !== null

  info.installing = registration.installing !== null

  const controller = navigator.serviceWorker.controller

  info.controlled =
    controller?.scriptURL === SCRIPT_URL

  const worker =
    info.controlled
      ? controller
      : registration.active ?? registration.waiting

  if (worker?.scriptURL === SCRIPT_URL) {
    info.cache = await queryCache(worker)
  }

  return info
}

export async function prepareOffline():
  Promise<OfflineInfo> {
  if (!OFFLINE_SUPPORTED) {
    throw new Error(
      '本番ビルドの安全な接続環境で実行してください。',
    )
  }

  const previous =
    await navigator.serviceWorker.getRegistration(
      BASE.href,
    )

  const registration =
    await navigator.serviceWorker.register(
      SCRIPT_URL,
      {
        scope: BASE.pathname,
        updateViaCache: 'none',
      },
    )

  if (
    previous?.scope === BASE.href &&
    registration.active
  ) {
    await registration.update()
  }

  const start = performance.now()

  while (performance.now() - start < 120000) {
    if (registration.active || registration.waiting) {
      return getOfflineInfo()
    }

    if (
      !registration.installing ||
      registration.installing.state === 'redundant'
    ) {
      throw new Error(
        'オフライン資源の取得に失敗しました。',
      )
    }

    await new Promise<void>((resolve) => {
      window.setTimeout(resolve, 250)
    })
  }

  throw new Error(
    'オフライン準備がタイムアウトしました。',
  )
}
