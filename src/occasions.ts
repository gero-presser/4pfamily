export type AnnualEvent = {
  id: string
  label: string
  month: number
  day: number
  category: 'family' | 'occasion'
  lead_days: number
}

export type CalendarEvent = {
  key: string
  label: string
  date: string
  kind: 'holiday' | 'school'
}

export type Occasion = {
  key: string
  label: string
  date: string
  kind: 'family' | 'occasion' | 'holiday' | 'school'
  leadDays: number
}

export type Dismissal = { event_key: string; event_date: string }

export function berlinToday(now = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(now)
}

function isoDate(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null
  return date.toISOString().slice(0, 10)
}

export function easterSunday(year: number): string {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1
  const result = isoDate(year, month, day)
  if (!result) throw new Error('Osterdatum ungültig')
  return result
}

export function dismissalKey(event: Occasion, today: string): string {
  return event.date === today ? `${event.key}:today` : event.key
}

export function occasionCelebration(event: Occasion, today: string): 'christmas' | 'new-year' | 'birthday' | 'easter' | null {
  if (event.date !== today) return null
  const label = event.label.toLocaleLowerCase('de')
  if (event.kind === 'family' && label.includes('geburtstag')) return 'birthday'
  if (event.kind !== 'family' && label.includes('weihnacht')) return 'christmas'
  if (label === 'silvester') return 'new-year'
  if (label === 'ostern') return 'easter'
  return null
}

export function upcomingOccasions(
  annual: AnnualEvent[], calendar: CalendarEvent[], dismissals: Dismissal[], today: string
): Occasion[] {
  const year = Number(today.slice(0, 4))
  const candidates: Occasion[] = []
  for (const event of annual) {
    const date = [year, year + 1].map(y => isoDate(y, event.month, event.day)).find(value => value && value >= today)
    if (date) candidates.push({ key: `annual:${event.id}`, label: event.label, date, kind: event.category, leadDays: event.lead_days })
  }
  for (const event of calendar) {
    candidates.push({ ...event, leadDays: event.kind === 'school' ? 5 : 3 })
  }
  for (const y of [year, year + 1]) {
    candidates.push({ key: `easter:${y}`, label: 'Ostern', date: easterSunday(y), kind: 'occasion', leadDays: 3 })
  }
  const hidden = new Set(dismissals.map(item => `${item.event_key}|${item.event_date}`))
  const currentDay = Date.parse(`${today}T00:00:00Z`)
  const visible = candidates.filter(event => {
    const days = (Date.parse(`${event.date}T00:00:00Z`) - currentDay) / 86400000
    return Number.isInteger(days) && days >= 0 && days <= event.leadDays && !hidden.has(`${dismissalKey(event, today)}|${event.date}`)
  }).sort((a, b) => Number(b.kind === 'family') - Number(a.kind === 'family')
    || a.date.localeCompare(b.date) || a.label.localeCompare(b.label, 'de') || a.key.localeCompare(b.key))
  const happeningToday = visible.filter(event => event.date === today)
  return happeningToday.length ? happeningToday : visible.slice(0, 1)
}

export function occasionMessage(event: Occasion, name: string, today: string): string {
  const days = (Date.parse(`${event.date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000
  if (days === 0) return `Heute ${event.kind === 'school' ? `beginnen die ${event.label}` : `ist ${event.label}`}!`
  const target = event.kind === 'school' ? `zum Beginn der ${event.label}`
    : event.label === 'Hochzeitstag' ? 'zum Hochzeitstag' : event.label
  return `Hallo ${name}, noch ${days} ${days === 1 ? 'Tag' : 'Tage'} bis ${target}.`
}
