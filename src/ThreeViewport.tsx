import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

export default function ThreeViewport() {
  const containerRef = useRef<HTMLDivElement>(null)
  const benchmarkRef = useRef<(() => void) | null>(null)

  const [running, setRunning] = useState(false)
  const [results, setResults] = useState<string[]>([])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    // 3D空間
    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#1e293b')

    // カメラ
    const camera = new THREE.PerspectiveCamera(
      45, 1, 0.1, 1000
    )

    camera.position.set(4, 3, 5)
    camera.lookAt(0, 0.5, 0)

    // 描画エンジン
    let renderer: THREE.WebGLRenderer

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
      })
    } catch {
      container.textContent = '3D描画を開始できませんでした。'
      return
    }

    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio, 1.5)
    )

    renderer.domElement.style.display = 'block'
    container.replaceChildren(renderer.domElement)

    // 視点操作
    const controls = new OrbitControls(
      camera, renderer.domElement
    )

    controls.target.set(0, 0.5, 0)
    controls.enableRotate = true
    controls.enableZoom = true
    controls.enablePan = true
    controls.enableDamping = false
    controls.minDistance = 1.5
    controls.maxDistance = 80
    controls.update()

    // 照明
    const ambientLight = new THREE.AmbientLight(
      0xffffff, 1.5
    )
    scene.add(ambientLight)

    const directionalLight = new THREE.DirectionalLight(
      0xffffff, 3
    )
    directionalLight.position.set(5, 8, 5)
    scene.add(directionalLight)

    // グリッド・座標軸
    const grid = new THREE.GridHelper(
      10, 10, 0x64748b, 0x475569
    )
    scene.add(grid)

    const axes = new THREE.AxesHelper(3)
    scene.add(axes)

    // 検証用モデル
    const geometry = new THREE.BoxGeometry(1, 1, 1)

    const material = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      roughness: 0.5,
      metalness: 0.1,
    })

    const cube = new THREE.Mesh(geometry, material)
    cube.position.y = 0.5
    scene.add(cube)

    // 描画
    function render() {
      renderer.render(scene, camera)
    }

    controls.addEventListener('change', render)

    // リサイズ
    function resize() {
      if (!container) return

      const width = container.clientWidth
      const height = container.clientHeight

      if (width === 0 || height === 0) return

      camera.aspect = width / height
      camera.updateProjectionMatrix()
      renderer.setSize(width, height)

      render()
    }

    const observer = new ResizeObserver(resize)
    observer.observe(container)
    resize()

    // 性能計測
    let frameId: number | null = null

    function startBenchmark() {
      if (frameId !== null) return

      setRunning(true)
      setResults(['描画性能を計測しています...'])

      controls.target.set(0, 0.5, 0)
      controls.enabled = false

      let startTime: number | null = null
      let measureStart: number | null = null
      let previousTime = 0

      const frameTimes: number[] = []

      function measure(time: number) {
        if (startTime === null) {
          startTime = time
        }

        const elapsed = time - startTime
        const angle = elapsed * 0.001

        camera.position.set(
          Math.cos(angle) * 6,
          3,
          Math.sin(angle) * 6
        )

        camera.lookAt(0, 0.5, 0)
        render()

        // 最初の1秒はウォームアップ
        if (elapsed >= 1000) {
          if (measureStart === null) {
            measureStart = time
          } else {
            frameTimes.push(time - previousTime)
          }

          previousTime = time

          const duration = time - measureStart

          // 5秒間の計測
          if (duration >= 5000 && frameTimes.length > 0) {
            const fps =
              frameTimes.length * 1000 / duration

            const average =
              duration / frameTimes.length

            const sorted = [...frameTimes].sort(
              (a, b) => a - b
            )

            const p95 = sorted[
              Math.ceil(sorted.length * 0.95) - 1
            ]

            const resolution = renderer.getDrawingBufferSize(
              new THREE.Vector2()
            )

            setResults([
              `平均FPS: ${fps.toFixed(1)}`,
              `平均フレーム時間: ${average.toFixed(2)} ms`,
              `P95フレーム時間: ${p95.toFixed(2)} ms`,
              `計測時間: ${(duration / 1000).toFixed(2)} 秒`,
              `描画フレーム数: ${frameTimes.length}`,
              `描画解像度: ${resolution.x} × ${resolution.y}`,
              `描画呼び出し数: ${renderer.info.render.calls}`,
              `三角形数: ${renderer.info.render.triangles}`,
              `暫定30FPS目標: ${fps >= 30 ? '達成' : '未達'}`,
            ])

            frameId = null
            controls.enabled = true
            controls.update()
            setRunning(false)
            return
          }
        }

        frameId = requestAnimationFrame(measure)
      }

      frameId = requestAnimationFrame(measure)
    }

    benchmarkRef.current = startBenchmark

    // 別のタブに移動した場合は計測を中止
    function handleVisibility() {
      if (document.hidden && frameId !== null) {
        cancelAnimationFrame(frameId)
        frameId = null
        controls.enabled = true
        controls.update()
        setRunning(false)
        setResults(['計測を中断しました。再実行してください。'])
      }
    }

    document.addEventListener(
      'visibilitychange', handleVisibility
    )

    // 終了処理
    return () => {
      if (frameId !== null) {
        cancelAnimationFrame(frameId)
      }

      benchmarkRef.current = null

      document.removeEventListener(
        'visibilitychange', handleVisibility
      )

      observer.disconnect()
      controls.removeEventListener('change', render)
      controls.dispose()
      geometry.dispose()
      material.dispose()
      grid.dispose()
      axes.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [])

  return (
    <section>
      <div
        ref={containerRef}
        style={{
          width: '100%',
          height: '60vh',
          minHeight: '300px',
          maxHeight: '520px',
          borderRadius: '8px',
          overflow: 'hidden',
        }}
      />

      <p style={{ color: '#94a3b8' }}>
        左ドラッグ：回転 ／ ホイール：拡大・縮小 ／
        右ドラッグ：視点移動
      </p>

      <button
        disabled={running}
        onClick={() => {
          if (benchmarkRef.current) {
            benchmarkRef.current()
          } else {
            setResults(['描画エンジンが利用できません。'])
          }
        }}
        style={{
          background: '#2563eb',
          color: '#ffffff',
          padding: '12px 24px',
          border: 'none',
          borderRadius: '8px',
          cursor: 'pointer',
        }}
      >
        {running ? '計測中...' : '描画性能を計測する'}
      </button>

      <div>
        {results.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
    </section>
  )
}