/** Punktzahlen zwischen 2 und 170, die man mit drei Darts nicht auf Doppel beenden kann */
const BOGEY = new Set([159, 162, 163, 165, 166, 168, 169])

export function isValidFinish(n: number): boolean {
  return Number.isInteger(n) && n >= 2 && n <= 170 && !BOGEY.has(n)
}

export function finishError(n: number): string | null {
  if (!Number.isInteger(n)) return 'Ein Finish ist eine ganze Zahl.'
  if (n < 2 || n > 170) return 'Ein Finish liegt zwischen 2 und 170.'
  if (BOGEY.has(n)) return `${n} kann man nicht checken.`
  return null
}
