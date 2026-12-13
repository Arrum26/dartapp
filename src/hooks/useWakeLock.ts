import { useEffect } from 'react'

/** Hält den Bildschirm an, solange `active` true ist (z. B. während einer Übung am Handy). */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let cancelled = false

    const request = async () => {
      try {
        const l = await navigator.wakeLock.request('screen')
        if (cancelled) void l.release()
        else lock = l
      } catch {
        // Nicht schlimm: dann geht der Bildschirm eben nach der normalen Zeit aus.
      }
    }

    void request()
    // Nach dem Wechsel in eine andere App gibt der Browser die Sperre frei, darum neu anfordern.
    const onVisible = () => {
      if (document.visibilityState === 'visible') void request()
    }
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
      void lock?.release().catch(() => {})
    }
  }, [active])
}
