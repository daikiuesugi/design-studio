import { useEffect, useState } from 'react'

import {
  OFFLINE_SUPPORTED,
  getOfflineInfo,
  prepareOffline,
  type OfflineInfo,
} from './projectOffline'

export default function ProjectOfflineTest() {
  const [info, setInfo] =
    useState<OfflineInfo | null>(null)

  const [busy, setBusy] = useState(false)

  const [error, setError] = useState('')

  useEffect(() => {
    if (!OFFLINE_SUPPORTED) return

    let active = true

    async function inspect() {
      try {
        const result = await getOfflineInfo()

        if (active) setInfo(result)
      } catch (cause: unknown) {
        if (active) {
          setError(
            cause instanceof Error
              ? cause.message
              : String(cause),
          )
        }
      }
    }

    void inspect()

    function onChange() {
      void inspect()
    }

    navigator.serviceWorker.addEventListener(
      'controllerchange',
      onChange,
    )

    return () => {
      active = false

      navigator.serviceWorker.removeEventListener(
        'controllerchange',
        onChange,
      )
    }
  }, [])

  async function run(prepare: boolean) {
    setBusy(true)
    setError('')

    try {
      setInfo(
        prepare
          ? await prepareOffline()
          : await getOfflineInfo(),
      )
    } catch (cause: unknown) {
      setError(
        cause instanceof Error
          ? cause.message
          : String(cause),
      )
    } finally {
      setBusy(false)
    }
  }

  const offlineReady =
    info?.controlled && info.cache?.ready

  const buttonStyle = {
    padding: '12px 18px',
    background: '#2563eb',
    color: '#ffffff',
    border: 'none',
    borderRadius: '8px',
    cursor: 'pointer',
  }

  return (
    <div style={{
      margin: '20px 0',
      padding: '16px',
      background: '#0f172a',
      borderRadius: '8px',
    }}>
      <h3>オフライン資源・動作検証</h3>

      {!OFFLINE_SUPPORTED ? (
        <p style={{ color: '#94a3b8' }}>
          オフライン準備は本番用プレビューで実行してください。
        </p>
      ) : (
        <>
          <div style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '8px',
          }}>
            <button
              onClick={() => void run(true)}
              disabled={busy}
              style={buttonStyle}
            >
              {busy
                ? '処理中...'
                : 'オフライン準備・更新確認'}
            </button>

            <button
              onClick={() => void run(false)}
              disabled={busy}
              style={buttonStyle}
            >
              キャッシュ状態を確認
            </button>
          </div>

          {error && (
            <p style={{ color: '#f87171' }}>{error}</p>
          )}

          {info && (
            <>
              <p>
                Service Worker:
                {' '}
                {info.registered ? '登録済み' : '未登録'}
              </p>

              <p>
                ページ制御:
                {' '}
                {info.controlled ? '有効' : '無効'}
              </p>

              <p style={{
                color: offlineReady
                  ? '#4ade80'
                  : '#fbbf24',
              }}>
                オフライン準備:
                {' '}
                {offlineReady ? '完了' : '未完了'}
              </p>

              {info.cache && (
                <>
                  <p>
                    キャッシュ版: {info.cache.version}
                  </p>

                  <p>
                    資源取得:
                    {' '}
                    {info.cache.cached} / {info.cache.expected}
                  </p>

                  <p>
                    対象容量:
                    {' '}
                    {(info.cache.totalBytes / 1024 / 1024).toFixed(2)}
                    {' '}MiB
                  </p>
                </>
              )}

              {!info.controlled && info.cache?.ready && (
                <p style={{ color: '#fbbf24' }}>
                  資源取得済み。作業を保存して
                  ページを再読み込みしてください。
                </p>
              )}

              {info.installing && (
                <p>新しい資源を取得中です。</p>
              )}

              {info.waiting && (
                <p style={{ color: '#fbbf24' }}>
                  更新版を準備済みです。
                  作業を保存し、DESIGN STUDIOの
                  関連タブを閉じて再度開いてください。
                </p>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}
