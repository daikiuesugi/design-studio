import ProjectStorageTest from './ProjectStorageTest'
import SketchConstraintTest from './SketchConstraintTest'
import type { CadMeshData } from './cadMesh'
import { useState } from 'react'
import { REVISION } from 'three'
import ThreeViewport from './ThreeViewport'
import CadKernelTest from './CadKernelTest'
function App() {
  const [cadMesh, setCadMesh] = useState<CadMeshData | null>(null)

  const [result, setResult] = useState<string[]>([])

  function checkWebGL2() {
    const canvas = document.createElement('canvas')
    canvas.width = 16
    canvas.height = 16

    const gl = canvas.getContext('webgl2')

    if (!gl) {
      setResult(['WebGL2: 非対応または利用不可'])
      return
    }

    const debug = gl.getExtension('WEBGL_debug_renderer_info')

    const renderer = debug
      ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL))
      : '取得不可'

    gl.clearColor(0, 1, 0, 1)
    gl.clear(gl.COLOR_BUFFER_BIT)

    const pixel = new Uint8Array(4)
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)

    const passed =
      pixel[0] === 0 &&
      pixel[1] === 255 &&
      pixel[2] === 0 &&
      pixel[3] === 255 &&
      gl.getError() === gl.NO_ERROR

    setResult([
      'WebGL2: 対応',
      `描画バッファ検証: ${passed ? '成功' : '失敗'}`,
      `Three.js: r${REVISION}`,
      `GPU Renderer: ${renderer}`,
      `最大テクスチャサイズ: ${gl.getParameter(gl.MAX_TEXTURE_SIZE)}`,
      `最大描画バッファサイズ: ${gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)}`,
      `ブラウザ: ${navigator.userAgent}`,
    ])

    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }

  return (
    <main style={{
      minHeight: '100vh',
      background: '#111827',
      color: '#ffffff',
      padding: '32px',
      fontFamily: 'sans-serif',
    }}>
      <h1>DESIGN STUDIO</h1>
      <p style={{ color: '#38bdf8' }}>
        Phase 00.3 - WebGL2 / Three.js Test
      </p>
      <button
        onClick={checkWebGL2}
        style={{
          background: '#2563eb',
          color: '#ffffff',
          padding: '12px 24px',
          border: 'none',
          borderRadius: '8px',
          cursor: 'pointer',
        }}
      >
        WebGL2の対応状況を確認する
      </button>

      <section style={{ marginTop: '24px' }}>
        {result.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </section>
            <ThreeViewport mesh={cadMesh} />
            <ProjectStorageTest />
      <SketchConstraintTest />
      <CadKernelTest onMesh={setCadMesh} />

      <footer
        style={{
          marginTop: '32px',
          padding: '20px',
          borderTop: '1px solid #475569',
          color: '#94a3b8',
          fontSize: '14px',
        }}
      >
        <h3>DESIGN STUDIOについて</h3>

        {import.meta.env.PROD ? (
          <a
            href={import.meta.env.BASE_URL + 'third-party/index.html'}
            style={{ color: '#7dd3fc' }}
          >
            オープンソースライセンス・第三者通知
          </a>
        ) : (
          <p>
            ライセンス情報は本番用プレビューで確認できます。
          </p>
        )}
      </footer>
    </main>
  )
}

export default App