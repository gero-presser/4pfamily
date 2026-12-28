import { describe, expect, it } from 'vitest'
import { berlinToday, easterSunday, occasionMessage, upcomingOccasion, type AnnualEvent, type CalendarEvent } from './occasions'
import { parseCalendar } from '../supabase/functions/calendar-nrw/calendar'

const family: AnnualEvent = { id: 'family', label: 'Familientag', month: 1, day: 4, category: 'family', lead_days: 10 }
const occasion: AnnualEvent = { id: 'occasion', label: 'Jahreswechsel', month: 12, day: 31, category: 'occasion', lead_days: 3 }
const holiday: CalendarEvent = { key: 'holiday:test', label: 'Feiertag', date: '2027-01-01', kind: 'holiday' }
const school: CalendarEvent = { key: 'school:test', label: 'Ferien', date: '2027-01-02', kind: 'school' }

describe('Besondere Termine', () => {
  it('priorisiert persönliche Termine auch über frühere allgemeine Termine', () => {
    expect(upcomingOccasion([family, occasion], [holiday, school], [], '2026-12-28')?.key).toBe('annual:family')
    expect(upcomingOccasion([], [holiday, school], [], '2026-12-28')?.key).toBe('school:test')
    expect(upcomingOccasion([occasion], [holiday, school], [], '2026-12-28')?.key).toBe('annual:occasion')
  })

  it('beachtet zehn, fünf und drei Tage und den Jahreswechsel', () => {
    expect(upcomingOccasion([family], [], [], '2026-12-24')).toBeNull()
    expect(upcomingOccasion([family], [], [], '2026-12-25')?.date).toBe('2027-01-04')
    expect(upcomingOccasion([], [school], [], '2026-12-27')).toBeNull()
    expect(upcomingOccasion([], [school], [], '2026-12-28')?.key).toBe('school:test')
    expect(upcomingOccasion([occasion], [], [], '2026-12-27')).toBeNull()
    expect(upcomingOccasion([occasion], [], [], '2026-12-28')?.date).toBe('2026-12-31')
    expect(upcomingOccasion([occasion], [], [], '2027-01-01')).toBeNull()
  })

  it('blendet nur das gewählte Vorkommnis aus und zeigt den nächsten Hinweis', () => {
    const hidden = [{ event_key: 'annual:family', event_date: '2027-01-04' }]
    expect(upcomingOccasion([family, occasion], [], hidden, '2026-12-28')?.key).toBe('annual:occasion')
    expect(upcomingOccasion([family], [], hidden, '2027-12-28')?.date).toBe('2028-01-04')
  })

  it('berechnet Ostersonntag und ignoriert ungültige Schalttage', () => {
    expect(easterSunday(2027)).toBe('2027-03-28')
    expect(easterSunday(2028)).toBe('2028-04-16')
    expect(upcomingOccasion([], [], [], '2027-03-25')?.label).toBe('Ostern')
    const leap = { ...family, month: 2, day: 29 }
    expect(upcomingOccasion([leap], [], [], '2027-02-20')).toBeNull()
    expect(upcomingOccasion([leap], [], [], '2028-02-20')?.date).toBe('2028-02-29')
  })

  it('nutzt das Berliner Datum und formuliert heute und morgen', () => {
    expect(berlinToday(new Date('2027-01-01T00:30:00+01:00'))).toBe('2027-01-01')
    const event = { key: 'x', label: 'Ferien', date: '2027-01-02', kind: 'school' as const, leadDays: 5 }
    expect(occasionMessage(event, 'Alex', '2027-01-01')).toContain('noch 1 Tag bis zum Beginn der Ferien')
    expect(occasionMessage(event, 'Alex', '2027-01-02')).toContain('heute beginnen die Ferien')
  })
})

describe('Kalenderquelle', () => {
  it('übernimmt nur gültige deutsche Namen und tatsächliche Ferienanfänge', () => {
    const source = [{ id: '11111111-1111-1111-1111-111111111111', startDate: '2027-01-02', endDate: '2027-01-09', name: [{ language: 'DE', text: 'Winterferien' }] }]
    expect(parseCalendar(source, 'school')).toEqual([{ key: 'school:11111111-1111-1111-1111-111111111111', label: 'Winterferien', date: '2027-01-02', kind: 'school' }])
    expect(() => parseCalendar([{ ...source[0], startDate: '2027-02-30' }], 'school')).toThrow()
    expect(() => parseCalendar([{ ...source[0], name: [] }], 'school')).toThrow()
    expect(() => parseCalendar({}, 'holiday')).toThrow()
  })
})
