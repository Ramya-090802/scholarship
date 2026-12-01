import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.js'
import { env } from './config/env.js'

function EnvConfigErrorScreen({ errors }) {
  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
        backgroundColor: '#f8fafc',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        color: '#0f172a',
      }}
    >
      <div
        style={{
          maxWidth: '560px',
          width: '100%',
          background: '#ffffff',
          border: '1px solid #fecaca',
          borderRadius: '12px',
          padding: '24px',
          boxShadow: '0 4px 16px rgba(15, 23, 42, 0.08)',
        }}
      >
        <h1 style={{ margin: '0 0 8px', fontSize: '1.25rem', color: '#b91c1c' }}>
          Frontend Configuration Error
        </h1>
        <p style={{ margin: '0 0 14px', fontSize: '0.95rem', color: '#334155', lineHeight: 1.5 }}>
          The application cannot start because one or more required frontend environment variables are missing or invalid.
        </p>
        <ul style={{ margin: '0 0 16px', paddingLeft: '20px', color: '#991b1b', fontSize: '0.9rem', lineHeight: 1.6 }}>
          {errors.map((err, idx) => (
            <li key={idx}>{err}</li>
          ))}
        </ul>
        <div
          style={{
            background: '#f1f5f9',
            borderRadius: '8px',
            padding: '12px 14px',
            fontSize: '0.85rem',
            color: '#1e293b',
            lineHeight: 1.5,
          }}
        >
          <strong>How to fix:</strong> Create or update <code>frontend/.env</code> (see{' '}
          <code>frontend/README.md</code>), verify <code>VITE_API_BASE_URL</code>,{' '}
          <code>VITE_BACKEND_URL</code>, and <code>VITE_APP_URL</code> have no trailing slash, and
          restart the Vite server.
        </div>
      </div>
    </div>
  )
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {!env.isValid ? (
      <EnvConfigErrorScreen errors={env.errors} />
    ) : (
      <BrowserRouter>
        <App />
      </BrowserRouter>
    )}
  </StrictMode>
)
