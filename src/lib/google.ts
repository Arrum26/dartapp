import { config } from '../data/config'

/*
 * Google Kalender direkt aus dem Browser:
 * Anmeldung über Google Identity Services (Zugriffstoken, ca. 1 Stunde gültig),
 * danach Aufrufe an die Calendar-API. Es läuft kein eigener Server.
 */

const SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
].join(' ')

const TOKEN_KEY = 'oche.googleToken'
const CALENDAR_KEY = 'oche.calendarId'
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

/* ---------- Token ---------- */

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

export function hasValidToken(): boolean {
  return readToken() !== null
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

/** Öffnet die Google-Anmeldung (muss durch einen Klick ausgelöst werden). */
export async function connectGoogle(): Promise<void> {
  if (!config.googleClientId) throw new Error('Google ist in dieser Version nicht eingerichtet.')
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
        localStorage.setItem(
          TOKEN_KEY,
          JSON.stringify({ token: r.access_token, expiresAt: Date.now() + (r.expires_in ?? 3600) * 1000 }),
        )
        resolve()
      },
      error_callback: (e) =>
        reject(new Error(e.type === 'popup_closed' ? 'Anmeldefenster wurde geschlossen.' : 'Die Anmeldung bei Google hat nicht geklappt.')),
    })
    client.requestAccessToken({ prompt: '' })
  })
}

export function disconnectGoogle(): void {
  const token = readToken()
  localStorage.removeItem(TOKEN_KEY)
  if (token) window.google?.accounts.oauth2.revoke(token)
}

export function getCalendarId(): string {
  return localStorage.getItem(CALENDAR_KEY) ?? 'primary'
}

export function setCalendarId(id: string): void {
  localStorage.setItem(CALENDAR_KEY, id)
}

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = readToken()
  if (!token) throw new NeedsAuthError()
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
