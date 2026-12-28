import { createClient } from 'npm:@supabase/supabase-js@2'
import { parseCalendar } from './calendar.ts'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
}
const respond = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors })

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors })
  if (req.method !== 'POST') return respond({ error: 'Methode nicht erlaubt' }, 405)
  const url = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !anonKey || !serviceKey) return respond({ error: 'Kalenderdienst nicht konfiguriert' }, 503)

  const authorization = req.headers.get('authorization')
  if (!authorization) return respond({ error: 'Anmeldung erforderlich' }, 401)
  const userClient = createClient(url, anonKey, { global: { headers: { Authorization: authorization } } })
  const { data: userData, error: authError } = await userClient.auth.getUser()
  if (authError || !userData.user) return respond({ error: 'Anmeldung erforderlich' }, 401)
  const { data: active, error: memberError } = await userClient.rpc('is_active_member')
  if (memberError) return respond({ error: 'Mitgliedschaft konnte nicht geprüft werden' }, 503)
  if (!active) return respond({ error: 'Kein Zugriff' }, 403)

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } })
  const { data: cache, error: cacheError } = await admin.from('calendar_nrw_cache')
    .select('events, valid_from, valid_to, refreshed_at').eq('id', true).single()
  if (cacheError) return respond({ error: 'Kalendercache nicht verfügbar' }, 503)
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date())
  const end = new Date(`${today}T00:00:00Z`)
  end.setUTCDate(end.getUTCDate() + 370)
  const validTo = end.toISOString().slice(0, 10)
  const horizon = new Date(`${today}T00:00:00Z`)
  horizon.setUTCDate(horizon.getUTCDate() + 10)
  const usable = cache.valid_from && cache.valid_from <= today && cache.valid_to && cache.valid_to >= today
    && cache.refreshed_at && Array.isArray(cache.events)
  const fresh = usable && cache.valid_to >= horizon.toISOString().slice(0, 10)
    && Date.now() - Date.parse(cache.refreshed_at) < 24 * 60 * 60 * 1000
  if (fresh) return respond({ events: cache.events, stale: false })

  const { data: reserved, error: reserveError } = await admin.rpc('reserve_calendar_nrw_refresh')
  if (reserveError) return respond({ error: 'Kalenderaktualisierung nicht verfügbar' }, 503)
  if (!reserved) {
    return usable
      ? respond({ events: cache.events, stale: true })
      : respond({ error: 'Kalender wird gerade aktualisiert oder ist vorübergehend nicht verfügbar' }, 503)
  }
  try {
    const params = new URLSearchParams({
      countryIsoCode: 'DE', subdivisionCode: 'DE-NW', languageIsoCode: 'DE',
      validFrom: today, validTo,
    })
    const fetchEvents = async (endpoint: string, kind: 'holiday' | 'school') => {
      const response = await fetch(`https://openholidaysapi.org/${endpoint}?${params}`, {
        signal: AbortSignal.timeout(10000),
      })
      if (!response.ok) throw new Error(`Kalenderquelle: HTTP ${response.status}`)
      return parseCalendar(await response.json(), kind)
    }
    const [holidays, school] = await Promise.all([
      fetchEvents('PublicHolidays', 'holiday'), fetchEvents('SchoolHolidays', 'school'),
    ])
    const events = [...holidays, ...school]
    const { error } = await admin.from('calendar_nrw_cache').update({
      events, valid_from: today, valid_to: validTo, refreshed_at: new Date().toISOString(),
    }).eq('id', true)
    if (error) throw new Error('Kalendercache konnte nicht gespeichert werden')
    return respond({ events, stale: false })
  } catch (error) {
    console.error('NRW-Kalenderaktualisierung fehlgeschlagen:', error instanceof Error ? error.message : 'unbekannt')
    return usable
      ? respond({ events: cache.events, stale: true })
      : respond({ error: 'NRW-Kalender derzeit nicht verfügbar' }, 503)
  }
})
