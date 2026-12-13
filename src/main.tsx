import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App.tsx'
import { ToastProvider } from './components/Toast.tsx'
import { ActiveRunProvider } from './run/ActiveRun.tsx'
import './styles.css'

// HashRouter, damit die App auf GitHub Pages ohne Server-Einstellungen funktioniert.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <ToastProvider>
        <ActiveRunProvider>
          <App />
        </ActiveRunProvider>
      </ToastProvider>
    </HashRouter>
  </StrictMode>,
)
