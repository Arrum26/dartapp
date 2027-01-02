/*
 * Supabase Edge Function "google-auth"
 *
 * Hält die dauerhafte Google-Erlaubnis (Refresh-Token) und gibt der App bei Bedarf
 * ein frisches Zugriffstoken (ca. 1 Stunde gültig). Das geheime Google-Passwort
 * (Client-Secret) liegt nur hier als Supabase-Secret, nie in der App.
 *
 * Schutz: Das Refresh-Token liegt in der Tabelle "records" (collection "googleAuth").
 * Die Funktion liest und schreibt dort mit dem App-Schlüssel der anfragenden App,
 * also greift dieselbe Regel (RLS) wie für alle anderen Daten.
 *
 * Benötigte Secrets: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET
 * JWT-Prüfung der Funktion ausschalten ("Verify JWT" aus).
 */

const GOOGLE_TOKEN = 'https://oauth2.googleapis.com/token'
const GOOGLE_REVOKE = 'https://oauth2.googleapis.com/revoke'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-app-key, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json(405, { error: 'method' })

  const clientId = Deno.env.get('GOOGLE_CLIENT_ID')
  const clientSecret = Deno.env.get('GOOGLE_CLIENT_SECRET')
  const base = Deno.env.get('SUPABASE_URL')
  if (!clientId || !clientSecret || !base) {
    return json(500, {
      error: 'not_configured',
      message: 'In Supabase fehlt das Secret GOOGLE_CLIENT_ID oder GOOGLE_CLIENT_SECRET.',
    })
  }

  const apikey = req.headers.get('apikey') ?? ''
  const appKey = req.headers.get('x-app-key') ?? ''
  if (!apikey || !appKey) return json(401, { error: 'app_key' })

  const dbHeaders: Record<string, string> = { apikey, 'x-app-key': appKey, 'Content-Type': 'application/json' }
  if (apikey.startsWith('eyJ')) dbHeaders.Authorization = `Bearer ${apikey}`
  const table = `${base}/rest/v1/records`
  const row = `${table}?collection=eq.googleAuth&id=eq.main`

  async function readRefresh(): Promise<string | null> {
    const r = await fetch(`${row}&select=data`, { headers: dbHeaders })
    if (!r.ok) throw new Error(`Datenbank-Fehler ${r.status}`)
    const rows = (await r.json()) as { data?: { refreshToken?: string } }[]
    return rows[0]?.data?.refreshToken ?? null
  }

  async function saveRefresh(refreshToken: string): Promise<boolean> {
    const now = new Date().toISOString()
    const r = await fetch(table, {
      method: 'POST',
      headers: { ...dbHeaders, Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify([
        { collection: 'googleAuth', id: 'main', data: { id: 'main', refreshToken, savedAt: now }, updated_at: now },
      ]),
    })
    return r.ok
  }

  async function deleteRow(): Promise<void> {
    await fetch(row, { method: 'DELETE', headers: dbHeaders })
  }

  async function google(params: Record<string, string>) {
    const r = await fetch(GOOGLE_TOKEN, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: clientId!, client_secret: clientSecret!, ...params }),
    })
    const body = (await r.json().catch(() => ({}))) as {
      access_token?: string
      expires_in?: number
      refresh_token?: string
      error?: string
      error_description?: string
    }
    return { ok: r.ok, body }
  }

  async function revoke(token: string): Promise<void> {
    await fetch(GOOGLE_REVOKE, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token }),
    }).catch(() => undefined)
  }

  let input: { action?: string; code?: string; redirectUri?: string }
  try {
    input = await req.json()
  } catch {
    return json(400, { error: 'bad_request' })
  }

  try {
    switch (input.action) {
      case 'status': {
        return json(200, { connected: (await readRefresh()) !== null })
      }

      case 'exchange': {
        if (!input.code || !input.redirectUri) return json(400, { error: 'bad_request' })
        const g = await google({
          grant_type: 'authorization_code',
          code: input.code,
          redirect_uri: input.redirectUri,
        })
        if (!g.ok || !g.body.access_token) {
          return json(400, { error: 'google', message: g.body.error_description ?? g.body.error ?? 'unbekannt' })
        }
        if (!g.body.refresh_token) {
          return json(400, { error: 'google', message: 'Google hat keine dauerhafte Erlaubnis geschickt.' })
        }
        if (!(await saveRefresh(g.body.refresh_token))) {
          await revoke(g.body.refresh_token)
          return json(403, { error: 'app_key' })
        }
        return json(200, { access_token: g.body.access_token, expires_in: g.body.expires_in ?? 3600 })
      }

      case 'token': {
        const refreshToken = await readRefresh()
        if (!refreshToken) return json(409, { error: 'not_connected' })
        const g = await google({ grant_type: 'refresh_token', refresh_token: refreshToken })
        if (g.body.error === 'invalid_grant') {
          // Erlaubnis wurde bei Google entzogen oder ist abgelaufen
          await deleteRow()
          return json(409, { error: 'not_connected' })
        }
        if (!g.ok || !g.body.access_token) {
          return json(502, { error: 'google', message: g.body.error_description ?? g.body.error ?? 'unbekannt' })
        }
        return json(200, { access_token: g.body.access_token, expires_in: g.body.expires_in ?? 3600 })
      }

      case 'disconnect': {
        const refreshToken = await readRefresh()
        if (refreshToken) await revoke(refreshToken)
        await deleteRow()
        return json(200, { ok: true })
      }

      default:
        return json(400, { error: 'bad_request' })
    }
  } catch (err) {
    return json(502, { error: 'server', message: err instanceof Error ? err.message : String(err) })
  }
})
