import type { SupabaseClient } from '@supabase/supabase-js'

// Zentrale Fächerliste: Erweiterung hier genügt, die Datenbank speichert den Namen als Text.
// Die Anzeige ist automatisch alphabetisch (deutsche Sortierung).
export const schoolSubjects = [
  'Deutsch', 'Mathematik', 'Englisch', 'Französisch', 'Biologie', 'Chemie', 'Physik', 'Geschichte',
  'Erdkunde', 'Politik / Wirtschaft', 'Informatik', 'Philosophie', 'Kunst', 'Musik', 'Sport', 'Sonstiges'
].sort((a, b) => a.localeCompare(b, 'de'))
export const schoolEventTypes = ['Arbeit', 'Test', 'Übungstag'] as const
export type SchoolEventType = typeof schoolEventTypes[number]

export type SchoolEvent = {
  id: string
  child_id: string
  event_type: SchoolEventType
  subject: string
  event_date: string
  note: string | null
}
export type SchoolEventInput = Omit<SchoolEvent, 'id'>
export type SchoolView = 'upcoming' | 'archive'

const berlinDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' })
const weekdays = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']

export const berlinToday = (now: Date = new Date()) => berlinDate.format(now)

// ISO-Datumsstrings sind lexikografisch vergleichbar; keine Zeitzonenumrechnung nötig.
export const isUpcoming = (eventDate: string, today: string) => eventDate >= today

export function formatSchoolDate(date: string) {
  const [year, month, day] = date.split('-').map(Number)
  const weekday = weekdays[new Date(Date.UTC(year, month - 1, day)).getUTCDay()]
  return `${weekday}, ${String(day).padStart(2, '0')}.${String(month).padStart(2, '0')}.${year}`
}

export function filterSchoolEvents(
  events: SchoolEvent[],
  opts: { view: SchoolView; today: string; childId: string; subject: string }
) {
  const list = events.filter(e =>
    (opts.view === 'upcoming') === isUpcoming(e.event_date, opts.today)
    && (opts.childId === 'all' || e.child_id === opts.childId)
    && (opts.subject === 'all' || e.subject === opts.subject))
  const sign = opts.view === 'upcoming' ? 1 : -1
  return list.sort((a, b) => sign * a.event_date.localeCompare(b.event_date))
}

export function validateSchoolInput(input: Partial<SchoolEventInput>) {
  if (!input.child_id) return 'Bitte ein Kind auswählen.'
  if (!input.event_type) return 'Bitte einen Typ auswählen.'
  if (!input.subject) return 'Bitte ein Schulfach auswählen.'
  if (!input.event_date || !/^\d{4}-\d{2}-\d{2}$/.test(input.event_date)) return 'Bitte ein Datum auswählen.'
  return ''
}

const columns = 'id,child_id,event_type,subject,event_date,note'

// Die Datenbank (RLS) entscheidet, was sichtbar ist; der Datumsfilter hier ist nur Komfort.
export async function listSchoolEvents(client: SupabaseClient, view: SchoolView, today: string) {
  const query = client.from('school_events').select(columns)
  const { data, error } = view === 'upcoming'
    ? await query.gte('event_date', today).order('event_date', { ascending: true })
    : await query.lt('event_date', today).order('event_date', { ascending: false })
  if (error) throw error
  return (data ?? []) as SchoolEvent[]
}

export async function countUpcomingSchoolEvents(client: SupabaseClient, today: string) {
  const { count, error } = await client.from('school_events').select('id', { count: 'exact', head: true }).gte('event_date', today)
  if (error) throw error
  return count ?? 0
}

export const formatSchoolCount = (count: number) => `${count} ${count === 1 ? 'Termin' : 'Termine'}`

export async function saveSchoolEvent(client: SupabaseClient, input: SchoolEventInput, id?: string) {
  const { error } = id
    ? await client.from('school_events').update(input).eq('id', id)
    : await client.from('school_events').insert(input)
  if (error) throw error
}

export async function deleteSchoolEvent(client: SupabaseClient, id: string) {
  const { error } = await client.from('school_events').delete().eq('id', id)
  if (error) throw error
}

export async function listSchoolChildren(client: SupabaseClient) {
  const { data, error } = await client.from('family_members').select('auth_user_id,name')
    .eq('role', 'reader').eq('active', true).order('name')
  if (error) throw error
  return (data ?? []).map(m => ({ id: m.auth_user_id as string, name: m.name as string }))
}

export const schoolEventIcons: Record<SchoolEventType, string> = { Arbeit: '📝', Test: '✅', Übungstag: '📚' }
export const schoolSoonDays = 10

// Kalendertage zwischen zwei ISO-Datumswerten (zeitzonenneutral über UTC)
export function daysUntil(today: string, date: string): number {
  const [ty, tm, td] = today.split('-').map(Number)
  const [dy, dm, dd] = date.split('-').map(Number)
  return Math.round((Date.UTC(dy, dm - 1, dd) - Date.UTC(ty, tm - 1, td)) / 86400000)
}

export function formatDaysUntil(days: number): string {
  if (days === 0) return 'Heute'
  if (days === 1) return 'Morgen'
  return `in ${days} Tagen`
}
