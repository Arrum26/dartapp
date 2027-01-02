# Einrichtung der Dart-App „Oche“

Diese Anleitung brauchst du nur einmal. Danach läuft die App auf deinem PC und deinem Android-Handy mit denselben Daten. Alles ist kostenlos.

Du brauchst drei Konten:

| Dienst | Wofür | Dauer |
|---|---|---|
| **Supabase** | speichert deine Daten online, damit PC und Handy dasselbe sehen | ca. 10 Minuten |
| **Google Cloud** | erlaubt der App, deinen Google Kalender zu lesen und Termine einzutragen | ca. 30 Minuten |
| **GitHub** | stellt die App ins Internet, damit du sie am Handy öffnen kannst | ca. 15 Minuten |

Die Reihenfolge unten ist die einfachste. Bis alles eingerichtet ist, funktioniert die App auch schon am PC und speichert dann im Browser.

---

## Schritt 1: Supabase (Datenspeicher)

1. Auf **supabase.com** ein kostenloses Konto anlegen (Anmelden mit GitHub oder E-Mail).
2. **New project** anlegen:
   - Name: zum Beispiel `oche`
   - Database Password: ein beliebiges sicheres Passwort (wird für die App nicht gebraucht, aber gut aufheben)
   - Region: **Central EU (Frankfurt)**
3. Warten, bis das Projekt fertig ist (1–2 Minuten).
4. Links auf **Project Settings → API Keys** bzw. **Data API**. Dort zwei Werte kopieren:
   - die **Project URL** (sieht aus wie `https://abcdefgh.supabase.co`)
   - den **publishable key** (beginnt mit `sb_publishable_`) oder, bei älteren Projekten, den **anon public key** (beginnt mit `eyJ`)
5. Im Projektordner die Datei `.env.example` kopieren und die Kopie `.env.local` nennen. Darin die beiden Werte eintragen:
   ```
   VITE_SUPABASE_URL=https://abcdefgh.supabase.co
   VITE_SUPABASE_ANON_KEY=sb_publishable_...
   ```
6. Einen **App-Schlüssel** ausdenken: ein langes Passwort (mindestens 12 Zeichen), zum Beispiel `Doppel16-und-Bullseye-2027`. Er schützt deine Daten, weil nur Geräte mit diesem Schlüssel lesen und schreiben dürfen. Gut merken oder im Passwort-Manager speichern.
7. App am PC starten (`npm run dev`), öffnen, oben rechts auf das **Zahnrad** (Einstellungen).
8. App-Schlüssel eintragen, dann **„SQL für die Einrichtung in Supabase“** aufklappen und **SQL kopieren**.
9. In Supabase links auf **SQL Editor**, das kopierte SQL einfügen und **Run** klicken. Es sollte „Success“ erscheinen.
10. Zurück in der App: **Verbinden und testen**. Wenn alles passt, steht dort „Speicherort: Supabase“. Hattest du vorher schon etwas eingetragen, bietet die App an, es hochzuladen.

> **Wichtig:** Kostenlose Supabase-Projekte werden nach 7 Tagen ohne Nutzung pausiert. Dann öffnest du supabase.com, klickst beim Projekt auf **Restore**, und nach ein paar Minuten geht alles wieder. Deine Daten bleiben erhalten. Wenn du die App regelmäßig nutzt, passiert das nicht.

---

## Schritt 2: GitHub (App ins Internet stellen)

1. Auf **github.com** ein kostenloses Konto anlegen. Dein Benutzername steckt später in der Adresse der App: `https://BENUTZERNAME.github.io/dartapp/`.
2. Oben rechts **+ → New repository**:
   - Name: `dartapp`
   - **Public** auswählen (GitHub Pages ist bei kostenlosen Konten nur für öffentliche Repositories möglich. Im Code stehen keine Passwörter; deine Daten schützt der App-Schlüssel.)
   - Sonst nichts ankreuzen, **Create repository**.
3. Im Repository **Settings → Pages**: bei **Source** „**GitHub Actions**“ auswählen.
4. **Settings → Secrets and variables → Actions → Tab „Variables“ → New repository variable**, dreimal:
   - `VITE_SUPABASE_URL` = deine Project URL
   - `VITE_SUPABASE_ANON_KEY` = dein publishable/anon key
   - `VITE_GOOGLE_CLIENT_ID` = kommt in Schritt 3 (kannst du später nachtragen)
5. Den Code hochladen. Im Terminal im Projektordner (ersetze BENUTZERNAME):
   ```
   git remote add origin https://github.com/BENUTZERNAME/dartapp.git
   git push -u origin main
   ```
   Beim ersten Mal öffnet sich ein Fenster zur Anmeldung bei GitHub.
6. Im Repository unter **Actions** siehst du, wie die App gebaut wird (ca. 1–2 Minuten). Danach ist sie unter `https://BENUTZERNAME.github.io/dartapp/` erreichbar.

Jedes Mal, wenn später etwas geändert und hochgeladen wird (`git push`), wird die App automatisch neu veröffentlicht.

---

## Schritt 3: Google Kalender

1. **console.cloud.google.com** öffnen und mit deinem Google-Konto anmelden (dem, in dem dein Kalender liegt).
2. Oben **Projekt auswählen → Neues Projekt**, Name zum Beispiel `Oche`, **Erstellen**, dann das Projekt auswählen.
3. **APIs & Dienste → Bibliothek**, nach **Google Calendar API** suchen und **Aktivieren**.
4. **APIs & Dienste → OAuth-Zustimmungsbildschirm** (heißt teils „Google Auth Platform“):
   - App-Name: `Oche`, Support-E-Mail: deine Adresse
   - Zielgruppe: **Extern**
   - Kontakt-E-Mail: deine Adresse, speichern
   - Unter **Zielgruppe → Testnutzer** deine eigene Gmail-Adresse hinzufügen
5. **Clients** (bzw. **Anmeldedaten → Anmeldedaten erstellen → OAuth-Client-ID**):
   - Anwendungstyp: **Webanwendung**
   - **Autorisierte JavaScript-Quellen** hinzufügen:
     - `http://localhost:5173`
     - `http://localhost:4173`
     - `https://BENUTZERNAME.github.io`
   - Erstellen und die **Client-ID** kopieren (endet auf `.apps.googleusercontent.com`)
6. Die Client-ID eintragen:
   - am PC in `.env.local`: `VITE_GOOGLE_CLIENT_ID=...`
   - bei GitHub als Variable `VITE_GOOGLE_CLIENT_ID` (siehe Schritt 2.4), danach unter **Actions** den letzten Lauf mit **Re-run all jobs** neu starten
7. In der App auf **Kalender → Verbinden**. Google warnt, dass die App nicht überprüft ist. Das ist normal bei eigenen Apps: **Weiter** klicken und den Zugriff auf den Kalender erlauben.

Ohne Schritt 3b gilt die Verbindung nur etwa eine Stunde, danach ist ein Klick auf „Verbinden“ nötig.

---

## Schritt 3b: Google dauerhaft verbinden

Google gibt der App im Browser nur eine Erlaubnis für etwa eine Stunde. Eine dauerhafte Erlaubnis gibt es nur für einen Server, der ein geheimes Passwort der App (das **Client-Secret**) aufbewahrt. Diesen Server übernimmt ein kleines Programm bei Supabase, eine **Edge Function**. Sie ist im kostenlosen Angebot enthalten. Danach verbindest du dich einmal, und die Verbindung gilt auf allen Geräten.

**In der Google Cloud Console** (console.cloud.google.com, Projekt `Oche`):

1. **Google Auth Platform → Clients** → deinen Client anklicken.
   - Unter **Autorisierte Weiterleitungs-URIs** hinzufügen: `https://BENUTZERNAME.github.io/dartapp/` (genau so, mit dem Schrägstrich am Ende). Für Tests am PC zusätzlich `http://localhost:5173/`.
   - Rechts bei **Client-Secrets** das Secret kopieren. Ist es nicht sichtbar, **Add secret** klicken und das neue kopieren.
   - **Speichern**.
2. **Google Auth Platform → Zielgruppe** → **App veröffentlichen** (Status „In Produktion“). Sonst verfällt die dauerhafte Erlaubnis bei Google nach 7 Tagen. Eine Prüfung durch Google ist für den eigenen Gebrauch nicht nötig. Beim Verbinden erscheint nur der Hinweis „Google hat diese App nicht überprüft“, den du mit **Erweitert → Weiter zu Oche** bestätigst.

**In Supabase** (supabase.com, dein Projekt):

3. Links **Edge Functions → Secrets** (oder **Project Settings → Edge Functions**), zwei Secrets anlegen:
   - `GOOGLE_CLIENT_ID` = deine Client-ID (dieselbe wie `VITE_GOOGLE_CLIENT_ID`)
   - `GOOGLE_CLIENT_SECRET` = das Secret aus Punkt 1
4. Links **Edge Functions → Deploy a new function → Via Editor**:
   - Name: `google-auth` (genau so)
   - Den ganzen Inhalt der Datei `supabase/functions/google-auth/index.ts` aus dem Projektordner in den Editor kopieren (vorhandenen Beispielcode vorher löschen)
   - **Deploy function**
5. Bei der Funktion `google-auth` unter **Details** (oder **Settings**) die Einstellung **Verify JWT** / **Enforce JWT verification** ausschalten und speichern. Der Schutz läuft über deinen App-Schlüssel.

**In der App:**

6. **Kalender → Verbinden**. Die Seite wechselt zu Google. Dort den Zugriff erlauben, danach kommst du automatisch zurück. Unter **Einstellungen → Google Kalender** steht dann „Die Verbindung erneuert sich automatisch“.

Das Client-Secret liegt nur bei Supabase, nie in der App oder bei GitHub. Die dauerhafte Erlaubnis liegt in deiner Supabase-Tabelle und ist wie deine übrigen Daten durch den App-Schlüssel geschützt. „Von Google abmelden“ in den Einstellungen löscht sie für alle Geräte.

---

## Schritt 4: Auf dem Handy installieren

1. Am Android-Handy in **Chrome** `https://BENUTZERNAME.github.io/dartapp/` öffnen.
2. Menü (⋮) → **App installieren** bzw. **Zum Startbildschirm hinzufügen**.
3. Die App vom Startbildschirm öffnen, **Zahnrad → App-Schlüssel** eintragen → **Verbinden und testen**.
4. Fertig. Am PC genauso: In Chrome oder Edge auf das Installieren-Symbol in der Adressleiste klicken, dann den App-Schlüssel einmal eintragen.

---

## Gut zu wissen

- **Sicherung:** Unter Einstellungen → „Sicherung herunterladen“ bekommst du alle Daten als Datei. Ab und zu machen schadet nicht.
- **Signal bei Übungen:** Der Ton kommt, solange die App offen ist. Der Bildschirm bleibt während einer Übung automatisch an.
- **Termine:** Angezeigt werden Termine mit Heimspiel, Auswärtsspiel, Vereinstraining oder Turnier im Titel sowie alle Termine, die du in der App anlegst (die werden unsichtbar markiert).
