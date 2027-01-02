import { useEffect, useState } from 'react'
import { useToast } from '../components/Toast'
import { googleConfigured } from '../data/config'
import { addDays, isoWeek, startOfWeek, toDateKey, toTimeKey } from '../lib/dates'
import {
  EVENT_TYPES,
  NeedsAuthError,
  connectGoogle,
  createEvent,
  deleteEvent,
  getCalendarId,
  clearGoogleRedirect,
  googleRedirectResult,
  mightBeConnected,
  listCalendars,
  listDartEvents,
  setCalendarId,
  updateEvent,
  type CalendarInfo,
  type DartEvent,
  type EventInput,
  type EventType,
} from '../lib/google'

const dayName = new Intl.DateTimeFormat('de-DE', { weekday: 'long' })
const dayDate = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit' })
const typeLabel = (t: EventType | null) => EVENT_TYPES.find((e) => e.value === t)?.label ?? 'Dart'

export function CalendarPage() {
  if (!googleConfigured) {
    return (
      <section className="card stack-sm">
        <h2 className="card-title">Google Kalender ist noch nicht eingerichtet</h2>
        <p className="muted">
          Damit die App deine Termine lesen und eintragen darf, braucht sie einmalig eine Google-Client-ID. Wie das
          geht, steht in der Anleitung (ANLEITUNG.md, Schritt „Google Kalender“).
        </p>
      </section>
    )
  }
  return <ConnectedCalendar />
}

type Editing = { mode: 'new'; date: string } | { mode: 'edit'; event: DartEvent } | null

function ConnectedCalendar() {
  const toast = useToast()
  const [connected, setConnected] = useState(() => googleRedirectResult() === null && mightBeConnected())
  const [returning, setReturning] = useState(() => googleRedirectResult() !== null)
  const [busy, setBusy] = useState(false)
  const [calendarId, setCalId] = useState(getCalendarId)
  const [calendars, setCalendars] = useState<CalendarInfo[]>([])
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()))
  const [events, setEvents] = useState<DartEvent[] | null>(null)
  const [reloadTick, setReloadTick] = useState(0)
  const [editing, setEditing] = useState<Editing>(null)
  const [todayKey] = useState(() => toDateKey(new Date()))

  const handleError = (err: unknown) => {
    if (err instanceof NeedsAuthError) setConnected(false)
    else toast(err instanceof Error ? err.message : String(err), 'error')
  }

  // Rückkehr von der Google-Anmeldung
  useEffect(() => {
    const result = googleRedirectResult()
    if (!result) return
    let alive = true
    result
      .then(() => {
        if (!alive) return
        clearGoogleRedirect()
        toast('Mit Google verbunden')
        setConnected(true)
      })
      .catch((err) => {
        if (!alive) return
        clearGoogleRedirect()
        toast(err instanceof Error ? err.message : String(err), 'error')
      })
      .finally(() => alive && setReturning(false))
    return () => {
      alive = false
    }
  }, [toast])

  useEffect(() => {
    if (!connected) return
    let alive = true
    listDartEvents(calendarId, weekStart, addDays(weekStart, 7))
      .then((list) => alive && setEvents(list))
      .catch((err) => {
        if (!alive) return
        setEvents([])
        if (err instanceof NeedsAuthError) setConnected(false)
        else toast(err instanceof Error ? err.message : String(err), 'error')
      })
    return () => {
      alive = false
    }
  }, [connected, calendarId, weekStart, reloadTick, toast])

  useEffect(() => {
    if (!connected) return
    listCalendars()
      .then(setCalendars)
      .catch(() => setCalendars([]))
  }, [connected])

  async function connect() {
    setBusy(true)
    try {
      if ((await connectGoogle()) === 'redirect') return // die Seite wechselt zu Google
      setEvents(null)
      setConnected(true)
    } catch (err) {
      toast(err instanceof Error ? err.message : String(err), 'error')
    }
    setBusy(false)
  }

  if (returning) {
    return (
      <section className="card stack-sm">
        <h2 className="card-title">Verbindung mit Google wird eingerichtet …</h2>
      </section>
    )
  }

  if (!connected) {
    return (
      <section className="card stack-sm">
        <h2 className="card-title">Mit Google Kalender verbinden</h2>
        <p className="muted">
          Google fragt einmal, ob die App deinen Kalender lesen und Termine eintragen darf. Danach bleibt die
          Verbindung bestehen.
        </p>
        <div className="row row-start">
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void connect()}>
            {busy ? 'Einen Moment …' : 'Verbinden'}
          </button>
        </div>
      </section>
    )
  }

  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  const weekEnd = addDays(weekStart, 6)

  if (editing) {
    return (
      <EventForm
        editing={editing}
        onCancel={() => setEditing(null)}
        onSaved={(msg) => {
          toast(msg)
          setEditing(null)
          setReloadTick((t) => t + 1)
        }}
        onError={handleError}
        calendarId={calendarId}
      />
    )
  }

  return (
    <div className="stack">
      <div className="week-head">
        <button
          type="button"
          className="icon-btn"
          aria-label="Vorherige Woche"
          onClick={() => setWeekStart(addDays(weekStart, -7))}
        >
          ‹
        </button>
        <div className="week-title">
          <strong>KW {isoWeek(weekStart)}</strong>
          <span className="muted small">
            {dayDate.format(weekStart)} – {dayDate.format(weekEnd)}
            {weekEnd.getFullYear()}
          </span>
        </div>
        <button
          type="button"
          className="icon-btn"
          aria-label="Nächste Woche"
          onClick={() => setWeekStart(addDays(weekStart, 7))}
        >
          ›
        </button>
        <button type="button" className="btn btn-ghost btn-small" onClick={() => setWeekStart(startOfWeek(new Date()))}>
          Heute
        </button>
        <span className="grow" />
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setEditing({ mode: 'new', date: todayKey >= toDateKey(weekStart) && todayKey <= toDateKey(weekEnd) ? todayKey : toDateKey(weekStart) })}
        >
          + Termin
        </button>
      </div>

      {events === null ? (
        <p className="muted">Lädt Termine …</p>
      ) : (
        <ul className="week-list">
          {days.map((day) => {
            const key = toDateKey(day)
            const dayEvents = events.filter((e) => toDateKey(e.start) === key)
            return (
              <li key={key} className={`week-day${key === todayKey ? ' today' : ''}`}>
                <div className="week-day-name">
                  <span>{dayName.format(day)}</span>
                  <span className="muted small">{dayDate.format(day)}</span>
                </div>
                <div className="week-day-events">
                  {dayEvents.length === 0 && <span className="muted small">Nichts geplant</span>}
                  {dayEvents.map((e) => (
                    <button key={e.id} type="button" className="event" onClick={() => setEditing({ mode: 'edit', event: e })}>
                      <span className="event-time">{e.allDay ? 'ganztägig' : `${toTimeKey(e.start)}–${toTimeKey(e.end)}`}</span>
                      <span className="event-title">{e.title}</span>
                      <span className={`event-type type-${e.type ?? 'none'}`}>{typeLabel(e.type)}</span>
                    </button>
                  ))}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {calendars.length > 1 && (
        <label className="field field-inline">
          <span className="field-label">Kalender</span>
          <select
            className="input select"
            value={calendarId}
            onChange={(e) => {
              setCalendarId(e.target.value)
              setCalId(e.target.value)
              setEvents(null)
            }}
          >
            {calendars.map((c) => (
              <option key={c.id} value={c.primary ? 'primary' : c.id}>
                {c.summary}
              </option>
            ))}
          </select>
        </label>
      )}
      <p className="muted small">
        Angezeigt werden Termine mit Heimspiel, Auswärtsspiel, Vereinstraining oder Turnier im Titel und alle Termine,
        die du hier anlegst.
      </p>
    </div>
  )
}

function EventForm({
  editing,
  calendarId,
  onCancel,
  onSaved,
  onError,
}: {
  editing: NonNullable<Editing>
  calendarId: string
  onCancel: () => void
  onSaved: (msg: string) => void
  onError: (err: unknown) => void
}) {
  const ev = editing.mode === 'edit' ? editing.event : null
  const [input, setInput] = useState<EventInput>(() =>
    ev
      ? {
          title: ev.title,
          type: ev.type ?? 'training',
          date: toDateKey(ev.start),
          startTime: ev.allDay ? '19:00' : toTimeKey(ev.start),
          endTime: ev.allDay ? '22:00' : toTimeKey(ev.end),
        }
      : { title: '', type: 'training', date: editing.mode === 'new' ? editing.date : '', startTime: '19:00', endTime: '21:00' },
  )
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  function changeStart(startTime: string) {
    // Ende mitverschieben, damit die Dauer gleich bleibt
    const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
    const dur = (toMin(input.endTime) - toMin(input.startTime) + 1440) % 1440 || 120
    const end = (toMin(startTime) + dur) % 1440
    const endTime = `${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`
    setInput({ ...input, startTime, endTime })
  }

  async function save() {
    if (!input.title.trim()) return setError('Bitte einen Titel eingeben.')
    if (!input.date || !input.startTime || !input.endTime) return setError('Bitte Datum und Uhrzeit ausfüllen.')
    setBusy(true)
    try {
      const data = { ...input, title: input.title.trim() }
      if (ev) await updateEvent(calendarId, ev.id, data)
      else await createEvent(calendarId, data)
      onSaved(ev ? 'Termin geändert' : 'Termin eingetragen')
    } catch (err) {
      setBusy(false)
      onError(err)
    }
  }

  async function remove() {
    if (!ev || !window.confirm(`Termin „${ev.title}“ aus dem Google Kalender löschen?`)) return
    setBusy(true)
    try {
      await deleteEvent(calendarId, ev.id)
      onSaved('Termin gelöscht')
    } catch (err) {
      setBusy(false)
      onError(err)
    }
  }

  return (
    <section className="card stack">
      <h2 className="card-title">{ev ? 'Termin bearbeiten' : 'Neuer Termin'}</h2>
      <label className="field">
        <span className="field-label">Titel</span>
        <input
          className="input"
          value={input.title}
          maxLength={120}
          placeholder="z. B. Heimspiel gegen DC Musterstadt"
          onChange={(e) => {
            setInput({ ...input, title: e.target.value })
            setError(null)
          }}
        />
      </label>
      <fieldset className="field">
        <legend className="field-label">Art</legend>
        <div className="chips">
          {EVENT_TYPES.map((t) => (
            <button
              key={t.value}
              type="button"
              className={`chip${input.type === t.value ? ' selected' : ''}`}
              aria-pressed={input.type === t.value}
              onClick={() => setInput({ ...input, type: t.value })}
            >
              {t.label}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="form-grid form-grid-3">
        <label className="field">
          <span className="field-label">Datum</span>
          <input className="input" type="date" value={input.date} onChange={(e) => setInput({ ...input, date: e.target.value })} />
        </label>
        <label className="field">
          <span className="field-label">Von</span>
          <input className="input" type="time" value={input.startTime} onChange={(e) => changeStart(e.target.value)} />
        </label>
        <label className="field">
          <span className="field-label">Bis</span>
          <input className="input" type="time" value={input.endTime} onChange={(e) => setInput({ ...input, endTime: e.target.value })} />
        </label>
      </div>
      {ev?.allDay && <p className="muted small">Dieser Termin ist ganztägig. Beim Speichern bekommt er die Uhrzeit oben.</p>}
      {error && <p className="error">{error}</p>}
      <div className="row">
        {ev && (
          <button type="button" className="btn btn-danger" disabled={busy} onClick={() => void remove()}>
            Löschen
          </button>
        )}
        <span className="grow" />
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          Abbrechen
        </button>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void save()}>
          Speichern
        </button>
      </div>
    </section>
  )
}
