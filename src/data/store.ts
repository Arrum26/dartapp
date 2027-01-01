import { useEffect, useState } from 'react'
import {
  COLLECTIONS,
  localBackend,
  supabaseBackend,
  type Backend,
  type CollectionName,
  type Rec,
} from './backend'
import { config, getAppKey, supabaseConfigured } from './config'
import type { ExerciseResult, Game, Opponent, TrainingPlan, TrainingSession, YearEntry } from './types'

/*
 * Zentrale Datenschicht: Zwischenspeicher pro Sammlung, Benachrichtigung der
 * Anzeigen bei Änderungen und Weitergabe an den aktiven Speicherort.
 */

function createBackend(): Backend {
  const appKey = getAppKey()
  if (supabaseConfigured && appKey) return supabaseBackend(config.supabaseUrl!, config.supabaseAnonKey!, appKey)
  return localBackend
}

let backend: Backend = createBackend()
const cache = new Map<CollectionName, Rec[]>()
const inflight = new Map<CollectionName, Promise<Rec[]>>()
const listeners = new Map<CollectionName, Set<() => void>>()
let errorHandler: (message: string) => void = (m) => console.error(m)

export function onStoreError(handler: (message: string) => void): void {
  errorHandler = handler
}

export function backendKind(): Backend['kind'] {
  return backend.kind
}

/** Nach Änderung des App-Schlüssels: Speicherort neu wählen und alles neu laden. */
export function reloadBackend(): void {
  backend = createBackend()
  refreshAll()
}

function notify(c: CollectionName): void {
  listeners.get(c)?.forEach((l) => l())
}

/** Verwirft den Zwischenspeicher, damit z. B. am Handy eingetragene Daten am PC erscheinen. */
export function refreshAll(): void {
  cache.clear()
  COLLECTIONS.forEach(notify)
}

function message(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

function load(c: CollectionName): Promise<Rec[]> {
  const cached = cache.get(c)
  if (cached) return Promise.resolve(cached)
  let p = inflight.get(c)
  if (!p) {
    const b = backend
    p = b
      .list(c)
      .then((list) => {
        if (b === backend) cache.set(c, list)
        return list
      })
      .finally(() => inflight.delete(c))
    inflight.set(c, p)
  }
  return p
}

async function put(c: CollectionName, items: Rec[]): Promise<void> {
  try {
    await backend.put(c, items)
  } catch (err) {
    errorHandler(message(err))
    throw err
  }
  const current = cache.get(c)
  if (current) {
    const byId = new Map(current.map((r) => [r.id, r]))
    for (const item of items) byId.set(item.id, item)
    cache.set(c, [...byId.values()])
  }
  notify(c)
}

async function remove(c: CollectionName, id: string): Promise<void> {
  try {
    await backend.remove(c, id)
  } catch (err) {
    errorHandler(message(err))
    throw err
  }
  const current = cache.get(c)
  if (current) cache.set(c, current.filter((r) => r.id !== id))
  notify(c)
}

function useCollection<T extends Rec>(c: CollectionName): T[] | null {
  const [data, setData] = useState<T[] | null>(() => (cache.get(c) as T[] | undefined) ?? null)
  useEffect(() => {
    let alive = true
    const update = () => {
      load(c)
        .then((list) => {
          if (alive) setData(list as T[])
        })
        .catch((err) => {
          errorHandler(message(err))
          if (alive) setData([])
        })
    }
    update()
    let set = listeners.get(c)
    if (!set) listeners.set(c, (set = new Set()))
    set.add(update)
    return () => {
      alive = false
      set.delete(update)
    }
  }, [c])
  return data
}

function collection<T extends Rec>(c: CollectionName) {
  return {
    list: () => load(c) as Promise<T[]>,
    put: (item: T) => put(c, [item]),
    putMany: (items: T[]) => put(c, items),
    remove: (id: string) => remove(c, id),
  }
}

export const db = {
  exerciseResults: collection<ExerciseResult>('exerciseResults'),
  trainingPlans: collection<TrainingPlan>('trainingPlans'),
  trainingSessions: collection<TrainingSession>('trainingSessions'),
  opponents: collection<Opponent>('opponents'),
  games: collection<Game>('games'),
  yearEntries: collection<YearEntry>('yearEntries'),
}

export const useExerciseResults = () => useCollection<ExerciseResult>('exerciseResults')
export const useTrainingPlans = () => useCollection<TrainingPlan>('trainingPlans')
export const useTrainingSessions = () => useCollection<TrainingSession>('trainingSessions')
export const useOpponents = () => useCollection<Opponent>('opponents')
export const useGames = () => useCollection<Game>('games')
export const useYearEntries = () => useCollection<YearEntry>('yearEntries')

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export const nowIso = () => new Date().toISOString()

/* ---------- Backup ---------- */

export interface BackupFile {
  app: 'oche'
  version: 1
  exportedAt: string
  data: Partial<Record<CollectionName, Rec[]>>
}

export async function exportAll(): Promise<BackupFile> {
  const data: BackupFile['data'] = {}
  for (const c of COLLECTIONS) data[c] = await backend.list(c)
  return { app: 'oche', version: 1, exportedAt: nowIso(), data }
}

/** Spielt ein Backup ein. Vorhandene Einträge mit gleicher ID werden überschrieben, nichts wird gelöscht. */
export async function importAll(file: unknown): Promise<number> {
  const f = file as Partial<BackupFile>
  if (!f || f.app !== 'oche' || typeof f.data !== 'object' || f.data === null) {
    throw new Error('Das ist keine Sicherungsdatei dieser App.')
  }
  let count = 0
  for (const c of COLLECTIONS) {
    const items = f.data[c]
    if (Array.isArray(items) && items.length > 0) {
      await put(c, items)
      count += items.length
    }
  }
  refreshAll()
  return count
}

/** Anzahl der Einträge, die noch lokal im Browser liegen (vor dem Umzug zu Supabase). */
export async function countLocal(): Promise<number> {
  let n = 0
  for (const c of COLLECTIONS) n += (await localBackend.list(c)).length
  return n
}

/** Kopiert die lokal gespeicherten Daten in den aktiven Speicherort (Supabase). */
export async function uploadLocal(): Promise<number> {
  let n = 0
  for (const c of COLLECTIONS) {
    const items = await localBackend.list(c)
    if (items.length) {
      await put(c, items)
      n += items.length
    }
  }
  refreshAll()
  return n
}

// Wenn die App wieder in den Vordergrund kommt, frische Daten holen (Handy ↔ PC).
if (typeof document !== 'undefined') {
  let hiddenSince = 0
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') hiddenSince = Date.now()
    else if (backend.kind === 'supabase' && Date.now() - hiddenSince > 30_000) refreshAll()
  })
}
