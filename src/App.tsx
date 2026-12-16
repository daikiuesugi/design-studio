function App() {
  return (
    <main style={{
      minHeight: '100vh',
      background: '#111827',
      color: '#ffffff',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      fontFamily: 'sans-serif',
      textAlign: 'center'
    }}>
      <p style={{ color: '#93c5fd', letterSpacing: '3px' }}>
        INTEGRATED CAD FOR EDUCATION
      </p>

      <h1 style={{ fontSize: '48px', margin: '16px 0' }}>
        DESIGN STUDIO
      </h1>

      <p>想像を、設計に。設計を、カタチに。</p>

      <div style={{
        background: '#1e293b',
        padding: '28px',
        borderRadius: '12px',
        marginTop: '30px'
      }}>
        <h2>Phase 00.1</h2>
        <p>開発環境・初回起動確認</p>
        <p>Version: v0.0.1-dev.1</p>
        <p style={{ color: '#86efac' }}>
          開発環境の起動に成功しました。
        </p>
      </div>

      <p style={{ color: '#94a3b8', marginTop: '30px' }}>
        React / TypeScript / Vite
      </p>
    </main>
  )
}

export default App
