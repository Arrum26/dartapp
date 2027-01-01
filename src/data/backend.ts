/*
 * Zwei Speicherorte mit derselben Schnittstelle:
 * - lokal im Browser (localStorage), solange Supabase nicht eingerichtet ist
 * - Supabase, damit PC und Handy dieselben Daten sehen
 */

export type CollectionName = 'exerciseResults' | 'trainingPlans' | 'trainingSessions' | 'opponents' | 'games' | 'yearEntries'

export const COLLECTIONS: CollectionName[] = [
  'exerciseResults',
  'trainingPlans',
  'trainingSessions',
  'opponents',
  'games',
  'yearEntries',
]

export interface Rec {
  id: string
}

export interface Backend {
  kind: 'local' | 'supabase'
  list(c: CollectionName): Promise<Rec[]>
  put(c: CollectionName, items: Rec[]): Promise<void>
  remove(c: CollectionName, id: string): Promise<void>
}

/* ---------- Lokal ---------- */

const localKey = (c: string) => `oche.${c}.v1`

function readLocal(c: string): Rec[] {
  try {
    const raw = localStorage.getItem(localKey(c))
    return raw ? (JSON.parse(raw) as Rec[]) : []
  } catch {
    return []
  }
}

function writeLocal(c: string, list: Rec[]): void {
  localStorage.setItem(localKey(c), JSON.stringify(list))
}

export const localBackend: Backend = {
  kind: 'local',
  async list(c) {
    return readLocal(c)
  },
  async put(c, items) {
    const byId = new Map(readLocal(c).map((r) => [r.id, r]))
    for (const item of items) byId.set(item.id, item)
    writeLocal(c, [...byId.values()])
  },
  async remove(c, id) {
    writeLocal(
      c,
      readLocal(c).filter((r) => r.id !== id),
    )
  },
}

/* ---------- Supabase (über die REST-Schnittstelle, ohne Zusatzbibliothek) ---------- */

const PAGE_SIZE = 1000

async function failure(res: Response): Promise<Error> {
  let detail = ''
  try {
    const body = (await res.json()) as { message?: string }
    detail = body.message ?? ''
  } catch {
    // keine Details
  }
  if (res.status === 401 || res.status === 403 || /row-level security/i.test(detail)) {
    return new Error('Supabase hat den Zugriff abgelehnt. Stimmt der App-Schlüssel?')
  }
  return new Error(`Supabase-Fehler ${res.status}${detail ? `: ${detail}` : ''}`)
}

export function supabaseBackend(url: string, anonKey: string, appKey: string): Backend {
  const headers: Record<string, string> = {
    apikey: anonKey,
    'x-app-key': appKey,
    'Content-Type': 'application/json',
  }
  // Der ältere "anon"-Schlüssel ist ein JWT und gehört zusätzlich in Authorization.
  // Der neuere "publishable"-Schlüssel (sb_publishable_…) reicht allein als apikey.
  if (anonKey.startsWith('eyJ')) headers.Authorization = `Bearer ${anonKey}`
  const endpoint = `${url}/rest/v1/records`

  async function request(input: string, init: RequestInit): Promise<Response> {
    let res: Response
    try {
      res = await fetch(input, init)
    } catch {
      throw new Error('Keine Verbindung zu Supabase. Bist du online?')
    }
    if (!res.ok) throw await failure(res)
    return res
  }

  return {
    kind: 'supabase',
    async list(c) {
      const all: Rec[] = []
      for (let offset = 0; ; offset += PAGE_SIZE) {
        const q = `?collection=eq.${encodeURIComponent(c)}&select=data&order=id&limit=${PAGE_SIZE}&offset=${offset}`
        const res = await request(endpoint + q, { headers })
        const rows = (await res.json()) as { data: Rec }[]
        all.push(...rows.map((r) => r.data))
        if (rows.length < PAGE_SIZE) return all
      }
    },
    async put(c, items) {
      if (items.length === 0) return
      const now = new Date().toISOString()
      const rows = items.map((data) => ({ collection: c, id: data.id, data, updated_at: now }))
      for (let i = 0; i < rows.length; i += 500) {
        await request(endpoint, {
          method: 'POST',
          headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify(rows.slice(i, i + 500)),
        })
      }
    },
    async remove(c, id) {
      await request(`${endpoint}?collection=eq.${encodeURIComponent(c)}&id=eq.${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers,
      })
    },
  }
}

/** Prüft, ob Lesen und Schreiben mit diesem App-Schlüssel klappt. */
export async function testSupabase(url: string, anonKey: string, appKey: string): Promise<void> {
  const b = supabaseBackend(url, anonKey, appKey)
  const probe = { id: `verbindungstest-${Date.now()}` }
  const c = '_test' as CollectionName
  await b.put(c, [probe])
  const found = (await b.list(c)).some((r) => r.id === probe.id)
  await b.remove(c, probe.id)
  if (!found) throw new Error('Schreiben ging, Lesen nicht. Stimmt der App-Schlüssel im SQL?')
}
