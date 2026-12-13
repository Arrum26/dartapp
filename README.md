# Oche – eigene Dart-App

Persönliche App (PWA) für Dart-Training, Spiele und Termine. Läuft im Browser am PC und auf dem Android-Handy.

**Einrichtung (Supabase, Google Kalender, Veröffentlichung): siehe [ANLEITUNG.md](ANLEITUNG.md).**

## App am PC starten

Im Terminal in diesem Ordner:

```
npm run dev
```

Danach die angezeigte Adresse (meist http://localhost:5173) im Browser öffnen. Beenden mit `Strg + C`.

## Wichtige Befehle

| Befehl | Wofür |
|---|---|
| `npm run dev` | App zum Ausprobieren starten, Änderungen erscheinen sofort |
| `npm run build` | Fertige Version in den Ordner `dist` bauen |
| `npm run preview` | Die gebaute Version ansehen |
| `npm run lint` | Code auf typische Fehler prüfen |
| `git push` | Änderungen hochladen; GitHub veröffentlicht die App dann automatisch |

## Funktionen

- **Kalender:** Wochenübersicht (Mo–So) der Dart-Termine aus Google Kalender; Termine anlegen, ändern, löschen.
- **Training › Trainings:** Trainings aus Übungen mit Richtzeit zusammenstellen, bearbeiten, kopieren, löschen und starten. Beim Start führt die App Übung für Übung durch, gibt nach der Richtzeit ein Signal und misst die Gesamtzeit.
- **Training › Übungen:** Einzelne Übungen mit Stoppuhr oder nur das Ergebnis eintragen.
- **Training › Statistiken:** Verlauf je Übung für einen wählbaren Zeitraum, Monatsauswertung mit Veränderung zum Vormonat.
- **Spiele:** Spiele nach dem Match eintragen (Gegner, Sets, Legs, Average, First 9, Doppelquote, bestes Leg, höchstes Finish, 180er/171+/140+, Highfinishes); Gegnerliste.
- **Spiele › Statistiken:** Kennzahlen, Verlauf, Monatsauswertung, Bilanz gegen jeden Gegner.
- **Einstellungen:** Verbindung zu Supabase, Datensicherung, Google-Abmeldung.

## Aufbau

- `src/data/exercises.ts`: alle Übungen mit Auswahl und Ergebnisfeld. Neue Übungen kommen hier dazu.
- `src/data/store.ts` und `backend.ts`: Speichern und Laden, im Browser oder in Supabase (eine Tabelle `records`).
- `src/data/config.ts`: Zugangsdaten aus `.env.local` bzw. den GitHub-Variablen, App-Schlüssel, SQL für Supabase.
- `src/lib/google.ts`: Google-Kalender-Anbindung.
- `src/run/ActiveRun.tsx`: laufende Übung bzw. laufendes Training.
- `src/pages/`: die einzelnen Bereiche.
- `.github/workflows/deploy.yml`: automatische Veröffentlichung auf GitHub Pages.
