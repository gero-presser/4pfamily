import { useEffect, useRef, useState } from 'react'
import { supabase } from './supabaseClient'
import { berlinToday, occasionMessage, upcomingOccasion, type AnnualEvent, type CalendarEvent, type Dismissal } from './occasions'

type NoticeData = {
  owner: string
  annual: AnnualEvent[]
  calendar: CalendarEvent[]
  dismissals: Dismissal[]
  warning: string
}

function isCalendarResponse(value: unknown): value is { events: CalendarEvent[]; stale: boolean } {
  if (!value || typeof value !== 'object' || !('events' in value) || !('stale' in value)) return false
  if (!Array.isArray(value.events) || typeof value.stale !== 'boolean') return false
  return value.events.every((event: unknown) => {
    if (!event || typeof event !== 'object') return false
    return 'key' in event && typeof event.key === 'string'
      && 'label' in event && typeof event.label === 'string'
      && 'date' in event && typeof event.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(event.date)
      && 'kind' in event && (event.kind === 'holiday' || event.kind === 'school')
  })
}

export function OccasionNotice({ userId, name, refreshToken, online }: {
  userId: string | null; name: string; refreshToken: number; online: boolean
}) {
  const [data, setData] = useState<NoticeData | null>(null)
  const [today, setToday] = useState(berlinToday)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const version = useRef(0)

  useEffect(() => {
    const timer = window.setInterval(() => setToday(berlinToday()), 60000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!supabase || !userId) return
    const client = supabase
    const currentVersion = ++version.current
    void (async () => {
      try {
        const [annual, dismissals, calendar] = await Promise.all([
          client.from('special_annual_events').select('id,label,month,day,category,lead_days'),
          client.from('special_event_dismissals').select('event_key,event_date').eq('user_id', userId).gte('event_date', today),
          client.functions.invoke('calendar-nrw', { body: {} }),
        ])
        if (version.current !== currentVersion) return
        if (annual.error || dismissals.error) {
          console.warn('Terminhinweise: persönliche Daten konnten nicht geladen werden')
          setData(previous => previous?.owner === userId ? { ...previous, warning: 'Terminhinweise konnten nicht aktualisiert werden.' } : null)
          setNotice('Terminhinweise konnten nicht geladen werden.')
          return
        }
        let events: CalendarEvent[] = []
        let warning = ''
        if (calendar.error || !isCalendarResponse(calendar.data)) {
          console.warn('Terminhinweise: NRW-Kalender nicht verfügbar')
          warning = 'Feiertage und Ferien sind derzeit nicht verfügbar.'
        } else {
          events = calendar.data.events
          if (calendar.data.stale) warning = 'Feiertage und Ferien sind möglicherweise nicht aktuell.'
        }
        setData({ owner: userId, annual: annual.data, dismissals: dismissals.data, calendar: events, warning })
        setNotice('')
      } catch {
        if (version.current !== currentVersion) return
        console.warn('Terminhinweise: Aktualisierung fehlgeschlagen')
        setData(previous => previous?.owner === userId ? { ...previous, warning: 'Terminhinweise konnten nicht aktualisiert werden.' } : null)
        setNotice('Terminhinweise konnten nicht geladen werden.')
      }
    })()
    return () => { version.current++ }
  }, [userId, refreshToken, today])

  const ownData = data?.owner === userId ? data : null
  const event = ownData && upcomingOccasion(ownData.annual, ownData.calendar, ownData.dismissals, today)
  const dismiss = async () => {
    if (!supabase || !event || !ownData || !userId || saving) return
    setSaving(true)
    setNotice('')
    version.current++
    try {
      const { error } = await supabase.from('special_event_dismissals').insert({
        user_id: userId, event_key: event.key, event_date: event.date,
      })
      if (error && error.code !== '23505') throw error
      setData(previous => previous?.owner === userId ? {
        ...previous, dismissals: [...previous.dismissals, { event_key: event.key, event_date: event.date }],
      } : previous)
    } catch (error) {
      console.warn('Terminhinweise: Ausblenden fehlgeschlagen', error)
      setNotice('Ausblenden nicht möglich. Bitte versuche es erneut.')
    } finally {
      setSaving(false)
    }
  }

  const warning = notice || ownData?.warning || (!online && ownData ? 'Terminhinweise sind möglicherweise nicht aktuell.' : '')
  if (!event && !warning) return null
  return <aside className="occasion-notice" aria-label="Besondere Termine">
    {event && <div className="occasion-row">
      <p>{occasionMessage(event, name, today)}</p>
      <button type="button" aria-label="Terminhinweis ausblenden" disabled={saving} onClick={() => void dismiss()}>×</button>
    </div>}
    {event && (event.kind === 'holiday' || event.kind === 'school') && <p className="occasion-credit">
      Quelle: <a href="https://www.openholidaysapi.org/" target="_blank" rel="noopener noreferrer">OpenHolidays API</a> · <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener noreferrer">ODbL</a>
    </p>}
    {warning && <p className="occasion-warning" role="status">{warning}</p>}
  </aside>
}
