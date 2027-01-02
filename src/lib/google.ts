import { config, getAppKey, supabaseConfigured } from '../data/config'

/*
 * Google Kalender direkt aus dem Browser.
 *
 * Dauerhafte Verbindung: Die App holt sich bei Google einmal eine Erlaubnis
 * (Anmeldung mit Weiterleitung). Die Supabase-Funktion "google-auth" bewahrt die
 * dauerhafte Erlaubnis auf und gibt bei Bedarf ein frisches Zugriffstoken
 * (ca. 1 Stunde gültig). So bleibt die Verbindung auf allen Geräten bestehen.
 *
 * Rückfall, solange die Funktion nicht eingerichtet ist: Anmeldung über Google
 * Identity Services im Fenster, gültig etwa eine Stunde.
 */

const SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
].join(' ')

const TOKEN_KEY = 'oche.googleToken'
const CALENDAR_KEY = 'oche.calendarId'
const STATE_KEY = 'oche.googleState'
const RETURN_KEY = 'oche.googleReturn'
const SERVER_KEY = 'oche.googleServer'
const API = 'https://www.googleapis.com/calendar/v3'

interface TokenResponse {
  access_token?: string
  expires_in?: number
  error?: string
  error_description?: string
}

interface TokenClient {
  requestAccessToken: (overrides?: { prompt?: string }) => void
}

declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient: (cfg: {
            client_id: string
            scope: string
            callback: (r: TokenResponse) => void
            error_callback?: (e: { type: string }) => void
          }) => TokenClient
          revoke: (token: string, done?: () => void) => void
        }
      }
    }
  }
}

export class NeedsAuthError extends Error {
  constructor() {
    super('Bitte mit Google verbinden.')
  }
}

/* ---------- Zugriffstoken (kurzlebig, pro Gerät zwischengespeichert) ---------- */

function readToken(): string | null {
  try {
    const raw = localStorage.getItem(TOKEN_KEY)
    if (!raw) return null
    const { token, expiresAt } = JSON.parse(raw) as { token: string; expiresAt: number }
    return Date.now() < expiresAt - 60_000 ? token : null
  } catch {
    return null
  }
}

function saveToken(token: string, expiresIn: number | undefined): void {
  localStorage.setItem(TOKEN_KEY, JSON.stringify({ token, expiresAt: Date.now() + (expiresIn ?? 3600) * 1000 }))
}

export function hasValidToken(): boolean {
  return readToken() !== null
}

/** true, wenn die Verbindung über Supabase dauerhaft läuft (zuletzt so verbunden) */
export function usesServerLink(): boolean {
  return localStorage.getItem(SERVER_KEY) === '1'
}

/* ---------- Supabase-Funktion "google-auth" ---------- */

type ServerResult<T> = { kind: 'ok'; data: T } | { kind: 'unavailable' } | { kind: 'not_connected' }

function serverPossible(): boolean {
  return supabaseConfigured && getAppKey() !== null && config.googleClientId !== null
}

/** Die App könnte verbunden sein (gültiges Token oder dauerhafte Verbindung über Supabase). */
export function mightBeConnected(): boolean {
  return hasValidToken() || serverPossible()
}

async function callServer<T>(action: string, extra: Record<string, unknown> = {}): Promise<ServerResult<T>> {
  if (!serverPossible()) return { kind: 'unavailable' }
  const key = config.supabaseAnonKey!
  const headers: Record<string, string> = { apikey: key, 'x-app-key': getAppKey()!, 'Content-Type': 'application/json' }
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`
  let res: Response
  try {
    res = await fetch(`${config.supabaseUrl}/functions/v1/google-auth`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ action, ...extra }),
    })
  } catch {
    // offline, Projekt pausiert oder Funktion noch nicht eingerichtet
    return { kind: 'unavailable' }
  }
  if (res.status === 404) return { kind: 'unavailable' }
  let body: Record<string, unknown> = {}
  try {
    body = (await res.json()) as Record<string, unknown>
  } catch {
    // keine Details
  }
  if (res.ok) return { kind: 'ok', data: body as T }
  if (body.error === 'not_connected') return { kind: 'not_connected' }
  if (body.error === 'app_key') throw new Error('Supabase hat den Zugriff abgelehnt. Stimmt der App-Schlüssel?')
  const msg = typeof body.message === 'string' ? body.message : `Fehler ${res.status}`
  throw new Error(`Google-Verbindung: ${msg}`)
}

let inflight: Promise<string> | null = null

/** Gibt ein gültiges Zugriffstoken, notfalls frisch über Supabase geholt. */
async function getAccessToken(): Promise<string> {
  const cached = readToken()
  if (cached) return cached
  if (!inflight) {
    inflight = (async () => {
      const r = await callServer<{ access_token: string; expires_in?: number }>('token')
      if (r.kind !== 'ok') {
        if (r.kind === 'not_connected') localStorage.removeItem(SERVER_KEY)
        throw new NeedsAuthError()
      }
      saveToken(r.data.access_token, r.data.expires_in)
      localStorage.setItem(SERVER_KEY, '1')
      return r.data.access_token
    })().finally(() => {
      inflight = null
    })
  }
  return inflight
}

/** Prüft, ob die Verbindung steht (holt dafür notfalls ein Token). */
export async function checkGoogleConnection(): Promise<boolean> {
  try {
    await getAccessToken()
    return true
  } catch {
    return false
  }
}

/* ---------- Verbinden ---------- */

function redirectUri(): string {
  return location.origin + location.pathname.replace(/index\.html$/, '')
}

let gisPromise: Promise<void> | null = null

function loadGis(): Promise<void> {
  if (window.google?.accounts) return Promise.resolve()
  if (!gisPromise) {
    gisPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script')
      s.src = 'https://accounts.google.com/gsi/client'
      s.async = true
      s.onload = () => resolve()
      s.onerror = () => {
        gisPromise = null
        reject(new Error('Google-Anmeldung konnte nicht geladen werden. Bist du online?'))
      }
      document.head.appendChild(s)
    })
  }
  return gisPromise
}

/** Rückfall: Anmeldung im Fenster, gültig etwa eine Stunde. */
async function connectWithPopup(): Promise<void> {
  await loadGis()
  await new Promise<void>((resolve, reject) => {
    const client = window.google!.accounts.oauth2.initTokenClient({
      client_id: config.googleClientId!,
      scope: SCOPES,
      callback: (r) => {
        if (r.error || !r.access_token) {
          reject(new Error(r.error_description ?? 'Die Anmeldung bei Google hat nicht geklappt.'))
          return
        }
        saveToken(r.access_token, r.expires_in)
        localStorage.removeItem(SERVER_KEY)
        resolve()
      },
      error_callback: (e) =>
        reject(new Error(e.type === 'popup_closed' ? 'Anmeldefenster wurde geschlossen.' : 'Die Anmeldung bei Google hat nicht geklappt.')),
    })
    client.requestAccessToken({ prompt: '' })
  })
}

/**
 * Verbindet mit Google (muss durch einen Klick ausgelöst werden).
 * 'redirect': Die Seite wechselt gleich zu Google und kommt danach zurück.
 * 'done': Die Verbindung steht schon.
 */
export async function connectGoogle(): Promise<'redirect' | 'done'> {
  if (!config.googleClientId) throw new Error('Google ist in dieser Version nicht eingerichtet.')
  const status = await callServer<{ connected: boolean }>('status')
  if (status.kind === 'ok') {
    // Schon auf einem anderen Gerät verbunden? Dann reicht ein frisches Token.
    if (status.data.connected && (await checkGoogleConnection())) return 'done'
    const state = crypto.randomUUID()
    localStorage.setItem(STATE_KEY, state)
    localStorage.setItem(RETURN_KEY, location.hash || '#/kalender')
    const params = new URLSearchParams({
      client_id: config.googleClientId,
      redirect_uri: redirectUri(),
      response_type: 'code',
      scope: SCOPES,
      access_type: 'offline',
      prompt: 'consent',
      include_granted_scopes: 'true',
      state,
    })
    location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${params}`)
    return 'redirect'
  }
  await connectWithPopup()
  return 'done'
}

/* ---------- Rückkehr von Google nach der Anmeldung ---------- */

let pendingRedirect: Promise<void> | null = null

/**
 * Beim Start der App aufrufen (vor dem ersten Zeichnen): Kommt die Seite gerade
 * von Google zurück, wird die Adresse aufgeräumt und die Erlaubnis bei Supabase
 * hinterlegt. Das Ergebnis holt sich der Kalender mit googleRedirectResult().
 */
export function handleGoogleRedirect(): void {
  const q = new URLSearchParams(location.search)
  const code = q.get('code')
  const error = q.get('error')
  if (!code && !error) return
  const state = q.get('state')
  const expected = localStorage.getItem(STATE_KEY)
  const back = localStorage.getItem(RETURN_KEY) ?? '#/kalender'
  localStorage.removeItem(STATE_KEY)
  localStorage.removeItem(RETURN_KEY)
  const uri = redirectUri()
  history.replaceState(null, '', location.pathname + back)

  if (error) {
    pendingRedirect = Promise.reject(
      new Error(error === 'access_denied' ? 'Du hast den Zugriff bei Google abgelehnt.' : `Google-Anmeldung abgebrochen (${error}).`),
    )
  } else if (!state || state !== expected) {
    pendingRedirect = Promise.reject(new Error('Die Google-Anmeldung konnte nicht zugeordnet werden. Bitte noch einmal verbinden.'))
  } else {
    pendingRedirect = (async () => {
      const r = await callServer<{ access_token: string; expires_in?: number }>('exchange', { code, redirectUri: uri })
      if (r.kind !== 'ok') throw new Error('Supabase ist gerade nicht erreichbar. Bitte noch einmal verbinden.')
      saveToken(r.data.access_token, r.data.expires_in)
      localStorage.setItem(SERVER_KEY, '1')
    })()
  }
  pendingRedirect.catch(() => undefined)
}

/** Ergebnis der Rückkehr von Google, falls die App gerade von dort kommt. */
export function googleRedirectResult(): Promise<void> | null {
  return pendingRedirect
}

export function clearGoogleRedirect(): void {
  pendingRedirect = null
}

/** Trennt die Verbindung (bei dauerhafter Verbindung für alle Geräte). */
export async function disconnectGoogle(): Promise<void> {
  const token = readToken()
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(SERVER_KEY)
  const r = await callServer('disconnect')
  if (r.kind === 'unavailable' && token) window.google?.accounts.oauth2.revoke(token)
}

export function getCalendarId(): string {
  return localStorage.getItem(CALENDAR_KEY) ?? 'primary'
}

export function setCalendarId(id: string): void {
  localStorage.setItem(CALENDAR_KEY, id)
}

async function api<T>(path: string, init: RequestInit = {}, retried = false): Promise<T> {
  const token = await getAccessToken()
  let res: Response
  try {
    res = await fetch(API + path, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...init.headers },
    })
  } catch {
    throw new Error('Keine Verbindung zu Google. Bist du online?')
  }
  if (res.status === 401) {
    localStorage.removeItem(TOKEN_KEY)
    // Bei dauerhafter Verbindung einmal mit frischem Token nochmal versuchen
    if (!retried) return api<T>(path, init, true)
    throw new NeedsAuthError()
  }
  if (!res.ok) {
    let msg = `Google-Fehler ${res.status}`
    try {
      const body = (await res.json()) as { error?: { message?: string } }
      if (body.error?.message) msg += `: ${body.error.message}`
    } catch {
      // keine Details
    }
    throw new Error(msg)
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T)
}

/* ---------- Kalender und Termine ---------- */

export interface CalendarInfo {
  id: string
  summary: string
  primary?: boolean
}

export async function listCalendars(): Promise<CalendarInfo[]> {
  const r = await api<{ items: CalendarInfo[] }>('/users/me/calendarList?minAccessRole=writer')
  return r.items
}

export type EventType = 'training' | 'liga' | 'turnier'

export const EVENT_TYPES: { value: EventType; label: string }[] = [
  { value: 'training', label: 'Training' },
  { value: 'liga', label: 'Liga' },
  { value: 'turnier', label: 'Turnier' },
]

interface RawEvent {
  id: string
  summary?: string
  location?: string
  start: { dateTime?: string; date?: string }
  end: { dateTime?: string; date?: string }
  extendedProperties?: { private?: Record<string, string> }
}

export interface DartEvent {
  id: string
  title: string
  location: string
  start: Date
  end: Date
  allDay: boolean
  type: EventType | null
}

/** Stichwörter, an denen dartbezogene Termine erkannt werden */
const KEYWORDS: { word: string; type: EventType }[] = [
  { word: 'vereinstraining', type: 'training' },
  { word: 'heimspiel', type: 'liga' },
  { word: 'auswärtsspiel', type: 'liga' },
  { word: 'auswaertsspiel', type: 'liga' },
  { word: 'turnier', type: 'turnier' },
]

function classify(e: RawEvent): EventType | null | undefined {
  const own = e.extendedProperties?.private?.ocheType as EventType | undefined
  if (own) return own
  const title = (e.summary ?? '').toLowerCase()
  const hit = KEYWORDS.find((k) => title.includes(k.word))
  return hit ? hit.type : undefined // undefined = kein Dart-Termin
}

function toDate(t: { dateTime?: string; date?: string }): Date {
  if (t.dateTime) return new Date(t.dateTime)
  const [y, m, d] = t.date!.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export async function listDartEvents(calendarId: string, from: Date, to: Date): Promise<DartEvent[]> {
  const params = new URLSearchParams({
    timeMin: from.toISOString(),
    timeMax: to.toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '250',
  })
  const r = await api<{ items: RawEvent[] }>(`/calendars/${encodeURIComponent(calendarId)}/events?${params}`)
  return r.items
    .map((e) => ({ e, type: classify(e) }))
    .filter(({ type }) => type !== undefined)
    .map(({ e, type }) => ({
      id: e.id,
      title: e.summary ?? '(ohne Titel)',
      location: e.location ?? '',
      start: toDate(e.start),
      end: toDate(e.end),
      allDay: !e.start.dateTime,
      type: type ?? null,
    }))
}

export interface EventInput {
  title: string
  type: EventType
  /** JJJJ-MM-TT */
  date: string
  /** HH:MM */
  startTime: string
  endTime: string
}

function eventBody(input: EventInput) {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  // Endet der Termin vor dem Start (z. B. 22:00–01:00), geht er bis zum nächsten Tag
  let endDate = input.date
  if (input.endTime <= input.startTime) {
    const [y, m, d] = input.date.split('-').map(Number)
    const next = new Date(y, m - 1, d + 1)
    endDate = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`
  }
  return {
    summary: input.title,
    start: { dateTime: `${input.date}T${input.startTime}:00`, timeZone },
    end: { dateTime: `${endDate}T${input.endTime}:00`, timeZone },
    extendedProperties: { private: { ocheType: input.type } },
  }
}

export function createEvent(calendarId: string, input: EventInput): Promise<unknown> {
  return api(`/calendars/${encodeURIComponent(calendarId)}/events`, {
    method: 'POST',
    body: JSON.stringify(eventBody(input)),
  })
}

export function updateEvent(calendarId: string, eventId: string, input: EventInput): Promise<unknown> {
  return api(`/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`, {
    method: 'PATCH',
    body: JSON.stringify(eventBody(input)),
  })
}

export function deleteEvent(calendarId: string, eventId: string): Promise<unknown> {
  return api(`/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`, {
    method: 'DELETE',
  })
}
