export type CalendarEvent = {
  key: string
  label: string
  date: string
  kind: 'holiday' | 'school'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function validDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value
}

export function parseCalendar(value: unknown, kind: CalendarEvent['kind']): CalendarEvent[] {
  if (!Array.isArray(value) || value.length > 500) throw new Error('Ungültige Kalenderantwort')
  return value.map(item => {
    if (!isRecord(item) || typeof item.id !== 'string' || !/^[a-f0-9-]{36}$/i.test(item.id)
      || !validDate(item.startDate) || !Array.isArray(item.name)) {
      throw new Error('Ungültiger Kalendereintrag')
    }
    const name = item.name.find((part: unknown) => isRecord(part) && part.language === 'DE')
    if (!isRecord(name) || typeof name.text !== 'string' || name.text.trim().length === 0 || name.text.length > 120) {
      throw new Error('Ungültiger Kalendername')
    }
    return { key: `${kind}:${item.id}`, label: name.text.trim(), date: item.startDate, kind }
  })
}
