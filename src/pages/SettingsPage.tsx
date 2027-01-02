import { useEffect, useRef, useState } from 'react'
import { useToast } from '../components/Toast'
import { testSupabase } from '../data/backend'
import { config, getAppKey, googleConfigured, setAppKey, setupSql, supabaseConfigured } from '../data/config'
import { backendKind, countLocal, exportAll, importAll, reloadBackend, uploadLocal } from '../data/store'
import { toDateKey } from '../lib/dates'
import { checkGoogleConnection, disconnectGoogle, usesServerLink } from '../lib/google'

export function SettingsPage() {
  return (
    <div className="stack-lg">
      <StorageSection />
      <BackupSection />
      <GoogleSection />
    </div>
  )
}

function StorageSection() {
  const toast = useToast()
  const [key, setKey] = useState(() => getAppKey() ?? '')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [kind, setKind] = useState(backendKind)
  const [localCount, setLocalCount] = useState<number | null>(null)

  useEffect(() => {
    if (kind === 'supabase') countLocal().then(setLocalCount)
  }, [kind])

  if (!supabaseConfigured) {
    return (
      <section className="card stack-sm">
        <h2 className="card-title">Speicherort: dieser Browser</h2>
        <p className="muted">
          Supabase ist in dieser Version noch nicht eingerichtet. Deine Daten liegen nur in diesem Browser auf diesem
          Gerät. Mach regelmäßig eine Sicherung (siehe unten). Wie du Supabase einrichtest, steht in ANLEITUNG.md.
        </p>
      </section>
    )
  }

  async function connect() {
    const k = key.trim()
    if (k.length < 12) {
      toast('Der App-Schlüssel sollte mindestens 12 Zeichen haben.', 'error')
      return
    }
    setBusy(true)
    try {
      await testSupabase(config.supabaseUrl!, config.supabaseAnonKey!, k)
      setAppKey(k)
      reloadBackend()
      setKind(backendKind())
      toast('Mit Supabase verbunden')
    } catch (err) {
      toast(err instanceof Error ? err.message : String(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  function disconnect() {
    if (!window.confirm('App-Schlüssel auf diesem Gerät entfernen? Die App zeigt dann nur noch lokale Daten.')) return
    setAppKey(null)
    reloadBackend()
    setKind(backendKind())
    toast('Verbindung zu Supabase getrennt')
  }

  async function upload() {
    setBusy(true)
    try {
      const n = await uploadLocal()
      toast(`${n} Einträge zu Supabase hochgeladen`)
      setLocalCount(0)
    } catch {
      // Fehler wird angezeigt
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card stack">
      <h2 className="card-title">
        Speicherort: {kind === 'supabase' ? 'Supabase (PC und Handy gleich)' : 'nur dieser Browser'}
      </h2>
      {kind === 'supabase' ? (
        <>
          <p className="muted">Dieses Gerät ist verbunden. Einträge erscheinen auf allen verbundenen Geräten.</p>
          {localCount !== null && localCount > 0 && (
            <div className="notice stack-sm">
              <p>
                In diesem Browser liegen noch {localCount} Einträge von vor der Verbindung. Sollen sie zu Supabase
                hochgeladen werden?
              </p>
              <div className="row row-start">
                <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void upload()}>
                  Hochladen
                </button>
              </div>
            </div>
          )}
          <div className="row row-start">
            <button type="button" className="btn btn-ghost" onClick={disconnect}>
              Verbindung auf diesem Gerät trennen
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="muted">
            Gib deinen App-Schlüssel ein, um dieses Gerät mit Supabase zu verbinden. Auf jedem Gerät einmal, am PC und am
            Handy derselbe.
          </p>
          <label className="field">
            <span className="field-label">App-Schlüssel</span>
            <div className="inline-add">
              <input
                className="input"
                type={show ? 'text' : 'password'}
                autoComplete="off"
                value={key}
                onChange={(e) => setKey(e.target.value)}
              />
              <button type="button" className="btn btn-ghost" onClick={() => setShow(!show)}>
                {show ? 'Verbergen' : 'Zeigen'}
              </button>
            </div>
          </label>
          <div className="row row-start">
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void connect()}>
              Verbinden und testen
            </button>
          </div>
          <details>
            <summary>SQL für die Einrichtung in Supabase</summary>
            <p className="muted small">
              Einmalig im SQL-Editor von Supabase ausführen. Der App-Schlüssel von oben ist schon eingesetzt.
            </p>
            {key.trim().length >= 12 ? (
              <>
                <pre className="code">{setupSql(key.trim())}</pre>
                <button
                  type="button"
                  className="btn btn-small"
                  onClick={() =>
                    void navigator.clipboard
                      .writeText(setupSql(key.trim()))
                      .then(() => toast('SQL kopiert'))
                      .catch(() => toast('Kopieren ging nicht, bitte von Hand markieren.', 'error'))
                  }
                >
                  SQL kopieren
                </button>
              </>
            ) : (
              <p className="muted small">Gib zuerst oben einen App-Schlüssel mit mindestens 12 Zeichen ein.</p>
            )}
          </details>
        </>
      )}
    </section>
  )
}

function BackupSection() {
  const toast = useToast()
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  async function download() {
    setBusy(true)
    try {
      const data = await exportAll()
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `oche-sicherung-${toDateKey(new Date())}.json`
      a.click()
      URL.revokeObjectURL(url)
      toast('Sicherung heruntergeladen')
    } catch (err) {
      toast(err instanceof Error ? err.message : String(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  async function upload(file: File) {
    setBusy(true)
    try {
      const json = JSON.parse(await file.text())
      if (!window.confirm('Sicherung einspielen? Einträge mit gleicher Kennung werden überschrieben, nichts wird gelöscht.'))
        return
      const n = await importAll(json)
      toast(`${n} Einträge eingespielt`)
    } catch (err) {
      toast(err instanceof SyntaxError ? 'Die Datei ist keine gültige Sicherung.' : err instanceof Error ? err.message : String(err), 'error')
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <section className="card stack">
      <h2 className="card-title">Datensicherung</h2>
      <p className="muted">
        Lädt alle Trainings, Übungen, Spiele und Gegner als Datei herunter. Mit „Sicherung einspielen“ holst du sie
        zurück, z. B. auf einem neuen Gerät.
      </p>
      <div className="row row-start">
        <button type="button" className="btn" disabled={busy} onClick={() => void download()}>
          Sicherung herunterladen
        </button>
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => fileRef.current?.click()}>
          Sicherung einspielen
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void upload(f)
          }}
        />
      </div>
    </section>
  )
}

function GoogleSection() {
  const toast = useToast()
  const [connected, setConnected] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!googleConfigured) return
    let alive = true
    void checkGoogleConnection().then((ok) => alive && setConnected(ok))
    return () => {
      alive = false
    }
  }, [])
  return (
    <section className="card stack-sm">
      <h2 className="card-title">Google Kalender</h2>
      {!googleConfigured ? (
        <p className="muted">Noch nicht eingerichtet (siehe ANLEITUNG.md).</p>
      ) : connected === null ? (
        <p className="muted">Verbindung wird geprüft …</p>
      ) : connected ? (
        <>
          <p className="muted">
            {usesServerLink()
              ? 'Verbunden. Die Verbindung erneuert sich automatisch, auf allen deinen Geräten.'
              : 'Verbunden. Die Verbindung gilt etwa eine Stunde, danach genügt ein Klick auf „Verbinden“.'}
          </p>
          <div className="row row-start">
            <button
              type="button"
              className="btn btn-ghost"
              disabled={busy}
              onClick={async () => {
                if (!window.confirm('Von Google abmelden? Der Kalender ist dann auf allen Geräten getrennt.')) return
                setBusy(true)
                try {
                  await disconnectGoogle()
                  setConnected(false)
                  toast('Von Google abgemeldet')
                } catch (err) {
                  toast(err instanceof Error ? err.message : String(err), 'error')
                }
                setBusy(false)
              }}
            >
              Von Google abmelden
            </button>
          </div>
        </>
      ) : (
        <p className="muted">Nicht verbunden. Verbinden kannst du dich im Bereich Kalender.</p>
      )}
    </section>
  )
}
