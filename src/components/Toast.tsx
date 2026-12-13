import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { onStoreError } from '../data/store'

type ToastKind = 'ok' | 'error'
interface ToastState {
  id: number
  text: string
  kind: ToastKind
}

const ToastContext = createContext<(text: string, kind?: ToastKind) => void>(() => {})

/** Kurze Meldung unten am Bildschirm, z. B. "Gespeichert" oder ein Fehler. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null)

  const show = useCallback((text: string, kind: ToastKind = 'ok') => {
    setToast({ id: Date.now(), text, kind })
  }, [])

  useEffect(() => {
    onStoreError((m) => show(m, 'error'))
  }, [show])

  useEffect(() => {
    if (!toast) return
    const id = window.setTimeout(() => setToast(null), toast.kind === 'error' ? 6000 : 3000)
    return () => window.clearTimeout(id)
  }, [toast])

  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast && (
        <div
          key={toast.id}
          className={`toast${toast.kind === 'error' ? ' toast-error' : ''}`}
          role={toast.kind === 'error' ? 'alert' : 'status'}
          onClick={() => setToast(null)}
        >
          {toast.text}
        </div>
      )}
    </ToastContext.Provider>
  )
}

// eslint-disable-next-line react/only-export-components
export function useToast() {
  return useContext(ToastContext)
}
