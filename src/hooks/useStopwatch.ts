import { useEffect, useState } from 'react'

/**
 * Stoppuhr mit Pause. Rechnet mit echten Zeitstempeln statt mitzuzählen,
 * damit die Zeit auch stimmt, wenn der Browser die Seite kurz drosselt.
 */
export function useStopwatch(autoStart = true) {
  const [accumulatedMs, setAccumulatedMs] = useState(0)
  const [startedAt, setStartedAt] = useState<number | null>(() => (autoStart ? Date.now() : null))
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (startedAt === null) return
    const id = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(id)
  }, [startedAt])

  const running = startedAt !== null
  const elapsedMs = accumulatedMs + (startedAt !== null ? Math.max(0, now - startedAt) : 0)

  function pause() {
    if (startedAt === null) return
    const t = Date.now()
    setAccumulatedMs((a) => a + (t - startedAt))
    setStartedAt(null)
    setNow(t)
  }

  function resume() {
    if (startedAt !== null) return
    const t = Date.now()
    setStartedAt(t)
    setNow(t)
  }

  return { elapsedSec: Math.floor(elapsedMs / 1000), running, pause, resume }
}
