const BUILD = /*__OFFLINE_BUILD__*/ null

const SCOPE = new URL(self.registration.scope)

const CACHE_PREFIX =
  `design-studio-offline:${SCOPE.pathname}:`

const CACHE_NAME =
  CACHE_PREFIX + BUILD.version

const assets = new Map(
  BUILD.assets.map((asset) => [
    new URL(asset.path, SCOPE).href,
    asset,
  ]),
)

const indexUrl =
  new URL('index.html', SCOPE).href

async function hash(bytes) {
  const result = await crypto.subtle.digest(
    'SHA-256',
    bytes,
  )

  return Array.from(new Uint8Array(result))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

async function fetchVerified(url, asset) {
  const response = await fetch(url, {
    cache: 'reload',
    credentials: 'same-origin',
    redirect: 'error',
  })

  if (!response.ok || response.redirected) {
    throw new Error(`資源の取得失敗: ${asset.path}`)
  }

  const bytes =
    await response.clone().arrayBuffer()

  if (
    bytes.byteLength !== asset.size ||
    await hash(bytes) !== asset.sha256
  ) {
    throw new Error(`資源の整合性エラー: ${asset.path}`)
  }

  return response
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(CACHE_NAME)

      for (const [url, asset] of assets) {
        const response = await fetchVerified(
          url,
          asset,
        )

        await cache.put(url, response)
      }
    } catch (error) {
      await caches.delete(CACHE_NAME)
      throw error
    }
  })())
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys()

    for (const key of keys) {
      if (
        key.startsWith(CACHE_PREFIX) &&
        key !== CACHE_NAME
      ) {
        await caches.delete(key)
      }
    }
  })())
})

async function serveAsset(url, asset) {
  try {
    const cache = await caches.open(CACHE_NAME)

    const cached = await cache.match(url, {
      ignoreVary: true,
    })

    if (cached) return cached

    const response = await fetchVerified(url, asset)

    await cache.put(url, response.clone())

    return response
  } catch {
    return new Response(
      '必要なオフライン資源がありません。ネットワーク接続を確認してください。',
      {
        status: 503,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
        },
      },
    )
  }
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return

  const url = new URL(event.request.url)

  if (url.origin !== SCOPE.origin) return

  let target = url.href

  if (
    event.request.mode === 'navigate' &&
    (
      url.pathname === SCOPE.pathname ||
      url.pathname === new URL(indexUrl).pathname
    )
  ) {
    target = indexUrl
  }

  const asset = assets.get(target)

  if (!asset) return

  event.respondWith(serveAsset(target, asset))
})

self.addEventListener('message', (event) => {
  if (
    event.data?.type !== 'CHECK_OFFLINE_READY' ||
    !event.ports[0]
  ) {
    return
  }

  const port = event.ports[0]

  event.waitUntil((async () => {
    try {
      const cache = await caches.open(CACHE_NAME)

      const keys = await cache.keys()

      const cachedUrls = new Set(
        keys.map((request) => request.url),
      )

      const missing = [...assets.keys()]
        .filter((url) => !cachedUrls.has(url))

      port.postMessage({
        type: 'OFFLINE_STATUS',
        version: BUILD.version,
        ready: missing.length === 0,
        cached: assets.size - missing.length,
        expected: assets.size,
        totalBytes: BUILD.totalBytes,
        missing,
      })
    } catch (error) {
      port.postMessage({
        type: 'OFFLINE_ERROR',
        message: String(error),
      })
    }
  })())
})
