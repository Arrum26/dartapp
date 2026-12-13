import { Link } from 'react-router-dom'
import { useToast } from '../../components/Toast'
import { db, useGames, useOpponents } from '../../data/store'
import type { Opponent } from '../../data/types'
import { formatDay } from '../../lib/dates'
import { fmtAvg, gameTypeLabel, outcome, outcomeLabel, outcomeShort, scoreText } from '../../lib/games'

export function GamesPage() {
  const games = useGames()
  const opponents = useOpponents()
  const toast = useToast()

  if (games === null || opponents === null) return <p className="muted">Lädt …</p>

  const nameOf = new Map(opponents.map((o) => [o.id, o.name]))
  const sorted = [...games].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
  const gameCount = new Map<string, number>()
  for (const g of games) gameCount.set(g.opponentId, (gameCount.get(g.opponentId) ?? 0) + 1)

  async function rename(o: Opponent) {
    const name = window.prompt('Neuer Name:', o.name)?.trim()
    if (!name || name === o.name) return
    if (opponents!.some((x) => x.id !== o.id && x.name.toLowerCase() === name.toLowerCase())) {
      toast(`Es gibt schon einen Gegner „${name}“.`, 'error')
      return
    }
    try {
      await db.opponents.put({ ...o, name })
      toast('Gegner umbenannt')
    } catch {
      // Fehler wird angezeigt
    }
  }

  async function remove(o: Opponent) {
    if (!window.confirm(`Gegner „${o.name}“ löschen?`)) return
    try {
      await db.opponents.remove(o.id)
      toast('Gegner gelöscht')
    } catch {
      // Fehler wird angezeigt
    }
  }

  return (
    <div className="stack-lg">
      <div className="stack">
        <div className="row row-start">
          <Link to="neu" className="btn btn-primary">
            + Spiel eintragen
          </Link>
        </div>
        {sorted.length === 0 ? (
          <div className="card">
            <p className="muted">Noch keine Spiele eingetragen.</p>
          </div>
        ) : (
          <ul className="list">
            {sorted.map((g) => {
              const o = outcome(g)
              return (
                <li key={g.id}>
                  <Link to={g.id} className="list-item list-link">
                    <span className={`result-badge result-${o}`} title={outcomeLabel[o]}>
                      {outcomeShort[o]}
                      <span className="sr-only"> {outcomeLabel[o]}</span>
                    </span>
                    <div className="list-main">
                      <div className="list-title">{nameOf.get(g.opponentId) ?? 'Unbekannter Gegner'}</div>
                      <div className="muted small">
                        {formatDay(g.date)} · {gameTypeLabel(g.type)} · {scoreText(g)}
                      </div>
                    </div>
                    <div className="list-value">{g.average !== null ? `Ø ${fmtAvg(g.average)}` : ''}</div>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {opponents.length > 0 && (
        <section className="stack">
          <h2 className="section-title">Gegner</h2>
          <ul className="list">
            {[...opponents]
              .sort((a, b) => a.name.localeCompare(b.name, 'de'))
              .map((o) => {
                const n = gameCount.get(o.id) ?? 0
                return (
                  <li key={o.id} className="list-item">
                    <div className="list-main">
                      <div className="list-title">{o.name}</div>
                      <div className="muted small">
                        {n} {n === 1 ? 'Spiel' : 'Spiele'}
                      </div>
                    </div>
                    <button type="button" className="btn btn-ghost btn-small" onClick={() => void rename(o)}>
                      Umbenennen
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`${o.name} löschen`}
                      title={n > 0 ? 'Gegner mit Spielen kann man nicht löschen' : 'Gegner löschen'}
                      disabled={n > 0}
                      onClick={() => void remove(o)}
                    >
                      ✕
                    </button>
                  </li>
                )
              })}
          </ul>
        </section>
      )}
    </div>
  )
}
