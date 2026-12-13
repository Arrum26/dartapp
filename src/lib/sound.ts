let ctx: AudioContext | null = null

/**
 * Browser erlauben Ton erst nach einer Nutzeraktion.
 * Deshalb beim Klick auf "Starten" aufrufen, damit der Alarm später sicher klingt.
 */
export function unlockAudio(): void {
  if (!ctx) ctx = new AudioContext()
  if (ctx.state === 'suspended') void ctx.resume()
}

/** Drei kurze Pieptöne plus Vibration (am Handy). */
export function playAlarm(): void {
  unlockAudio()
  const c = ctx!
  const start = c.currentTime + 0.05
  for (let i = 0; i < 3; i++) {
    const t = start + i * 0.45
    const osc = c.createOscillator()
    const gain = c.createGain()
    osc.type = 'sine'
    osc.frequency.value = 880
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(0.6, t + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35)
    osc.connect(gain).connect(c.destination)
    osc.start(t)
    osc.stop(t + 0.4)
  }
  navigator.vibrate?.([300, 150, 300, 150, 300])
}
