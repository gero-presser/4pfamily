import { describe, expect, it } from 'vitest'
import { berlinToday, dismissalKey, easterSunday, occasionCelebration, occasionMessage, upcomingOccasions, type AnnualEvent, type CalendarEvent } from './occasions'
import { parseCalendar } from '../supabase/functions/calendar-nrw/calendar'

const family: AnnualEvent = { id: 'family', label: 'Familientag', month: 1, day: 4, category: 'family', lead_days: 10 }
const occasion: AnnualEvent = { id: 'occasion', label: 'Jahreswechsel', month: 12, day: 31, category: 'occasion', lead_days: 3 }
const holiday: CalendarEvent = { key: 'holiday:test', label: 'Feiertag', date: '2027-01-01', kind: 'holiday' }
const school: CalendarEvent = { key: 'school:test', label: 'Ferien', date: '2027-01-02', kind: 'school' }

describe('Besondere Termine', () => {
  it('priorisiert persönliche Termine auch über frühere allgemeine Termine', () => {
    expect(upcomingOccasions([family, occasion], [holiday, school], [], '2026-12-28')[0]?.key).toBe('annual:family')
    expect(upcomingOccasions([], [holiday, school], [], '2026-12-28')[0]?.key).toBe('school:test')
    expect(upcomingOccasions([occasion], [holiday, school], [], '2026-12-28')[0]?.key).toBe('annual:occasion')
  })

  it('beachtet zehn, fünf und drei Tage und den Jahreswechsel', () => {
    expect(upcomingOccasions([family], [], [], '2026-12-24')).toEqual([])
    expect(upcomingOccasions([family], [], [], '2026-12-25')[0]?.date).toBe('2027-01-04')
    expect(upcomingOccasions([], [school], [], '2026-12-27')).toEqual([])
    expect(upcomingOccasions([], [school], [], '2026-12-28')[0]?.key).toBe('school:test')
    expect(upcomingOccasions([occasion], [], [], '2026-12-27')).toEqual([])
    expect(upcomingOccasions([occasion], [], [], '2026-12-28')[0]?.date).toBe('2026-12-31')
    expect(upcomingOccasions([occasion], [], [], '2027-01-01')).toEqual([])
  })

  it('blendet nur das gewählte Vorkommnis aus und zeigt den nächsten Hinweis', () => {
    const hidden = [{ event_key: 'annual:family', event_date: '2027-01-04' }]
    expect(upcomingOccasions([family, occasion], [], hidden, '2026-12-28')[0]?.key).toBe('annual:occasion')
    expect(upcomingOccasions([family], [], hidden, '2027-12-28')[0]?.date).toBe('2028-01-04')
  })

  it('zeigt alle heutigen Ereignisse vor späteren Familienterminen', () => {
    const christmas: AnnualEvent = { ...occasion, id: 'christmas', label: 'Weihnachten', month: 12, day: 24 }
    const birthday: AnnualEvent = { ...family, id: 'birthday', label: 'Alex Geburtstag', month: 12, day: 24 }
    const events = upcomingOccasions([family, christmas, birthday], [], [], '2026-12-24')
    expect(events.map(event => event.label)).toEqual(['Alex Geburtstag', 'Weihnachten'])
    expect(occasionMessage(events[1], 'Alex', '2026-12-24')).toBe('Heute ist Weihnachten!')
  })

  it('zeigt einen zuvor ausgeblendeten Termin am Tag selbst erneut, aber nicht nach erneutem Ausblenden', () => {
    const christmas: AnnualEvent = { ...occasion, id: 'christmas', label: 'Weihnachten', month: 12, day: 24 }
    const hidden = [{ event_key: 'annual:christmas', event_date: '2026-12-24' }]
    expect(upcomingOccasions([christmas], [], hidden, '2026-12-23')).toEqual([])
    const [event] = upcomingOccasions([christmas], [], hidden, '2026-12-24')
    expect(event?.label).toBe('Weihnachten')
    hidden.push({ event_key: dismissalKey(event, '2026-12-24'), event_date: event.date })
    expect(upcomingOccasions([christmas], [], hidden, '2026-12-24')).toEqual([])
    expect(upcomingOccasions([christmas], [], hidden, '2027-12-24')[0]?.label).toBe('Weihnachten')
  })

  it('wählt Animationen nur am jeweiligen Tag und passend zum Ereignis', () => {
    const christmas: AnnualEvent = { ...occasion, id: 'christmas', label: 'Weihnachten', month: 12, day: 24 }
    const newYear: AnnualEvent = { ...occasion, label: 'Silvester' }
    const birthday: AnnualEvent = { ...family, label: 'Alex Geburtstag' }
    const christmasEvent = upcomingOccasions([christmas], [], [], '2026-12-24')[0]
    expect(occasionCelebration(christmasEvent, '2026-12-24')).toBe('christmas')
    expect(occasionCelebration(christmasEvent, '2026-12-23')).toBeNull()
    expect(occasionCelebration(upcomingOccasions([newYear], [], [], '2026-12-31')[0], '2026-12-31')).toBe('new-year')
    expect(occasionCelebration(upcomingOccasions([birthday], [], [], '2027-01-04')[0], '2027-01-04')).toBe('birthday')
    expect(occasionCelebration(upcomingOccasions([], [], [], '2027-03-28')[0], '2027-03-28')).toBe('easter')
    expect(occasionCelebration(upcomingOccasions([family], [], [], '2027-01-04')[0], '2027-01-04')).toBeNull()
    const christmasHoliday = { ...holiday, label: '1. Weihnachtstag', leadDays: 3 }
    expect(occasionCelebration(christmasHoliday, christmasHoliday.date)).toBe('christmas')
  })

  it('berechnet Ostersonntag und ignoriert ungültige Schalttage', () => {
    expect(easterSunday(2027)).toBe('2027-03-28')
    expect(easterSunday(2028)).toBe('2028-04-16')
    expect(upcomingOccasions([], [], [], '2027-03-25')[0]?.label).toBe('Ostern')
    const leap = { ...family, month: 2, day: 29 }
    expect(upcomingOccasions([leap], [], [], '2027-02-20')).toEqual([])
    expect(upcomingOccasions([leap], [], [], '2028-02-20')[0]?.date).toBe('2028-02-29')
  })

  it('nutzt das Berliner Datum und formuliert heute und morgen', () => {
    expect(berlinToday(new Date('2027-01-01T00:30:00+01:00'))).toBe('2027-01-01')
    const event = { key: 'x', label: 'Ferien', date: '2027-01-02', kind: 'school' as const, leadDays: 5 }
    expect(occasionMessage(event, 'Alex', '2027-01-01')).toContain('noch 1 Tag bis zum Beginn der Ferien')
    expect(occasionMessage(event, 'Alex', '2027-01-02')).toBe('Heute beginnen die Ferien!')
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
