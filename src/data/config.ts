/*
 * Zugangsdaten kommen beim Bauen aus Umgebungsvariablen (.env.local am PC,
 * Repository-Variablen bei GitHub). Sie sind nicht geheim: Der Schutz der Daten
 * läuft über den App-Schlüssel, der nur auf deinen Geräten gespeichert ist.
 */

function clean(value: string | undefined): string | null {
  const v = value?.trim()
  return v ? v : null
}

export const config = {
  supabaseUrl: clean(import.meta.env.VITE_SUPABASE_URL)?.replace(/\/+$/, '') ?? null,
  supabaseAnonKey: clean(import.meta.env.VITE_SUPABASE_ANON_KEY),
  googleClientId: clean(import.meta.env.VITE_GOOGLE_CLIENT_ID),
}

export const supabaseConfigured = config.supabaseUrl !== null && config.supabaseAnonKey !== null
export const googleConfigured = config.googleClientId !== null

const APP_KEY_STORAGE = 'oche.appKey'

/** Der App-Schlüssel schützt die Daten in Supabase. Er wird pro Gerät einmal eingegeben. */
export function getAppKey(): string | null {
  return localStorage.getItem(APP_KEY_STORAGE)
}

export function setAppKey(key: string | null): void {
  if (key) localStorage.setItem(APP_KEY_STORAGE, key)
  else localStorage.removeItem(APP_KEY_STORAGE)
}

/** SQL, das einmalig in Supabase ausgeführt wird. Der App-Schlüssel wird direkt eingesetzt. */
export function setupSql(appKey: string): string {
  const key = appKey.replace(/'/g, "''")
  return `-- Tabelle für alle Daten der Dart-App
create table if not exists public.records (
  collection text not null,
  id text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (collection, id)
);

alter table public.records enable row level security;

grant select, insert, update, delete on public.records to anon;

-- Nur Anfragen mit deinem App-Schlüssel dürfen lesen und schreiben
drop policy if exists "nur mit app-schluessel" on public.records;
create policy "nur mit app-schluessel" on public.records
  for all to anon
  using (coalesce(current_setting('request.headers', true)::json->>'x-app-key', '') = '${key}')
  with check (coalesce(current_setting('request.headers', true)::json->>'x-app-key', '') = '${key}');`
}
