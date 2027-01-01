import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabaseClient'

export type JournalEntry = { id: string; created_at: string; entry_date: string; actor_name: string; module: string; message: string }

const icons: Record<string, string> = { 'To Do': '✓', 'Wünsche': '★', 'Essen': '🍽', 'Hunderunde': '🐾', 'Schule': '🎓', '4P Pet': '🐣' }

export const groupByDate = (entries: JournalEntry[]) => {
  const groups: { date: string; entries: JournalEntry[] }[] = []
  for (const entry of entries) {
    const last = groups[groups.length - 1]
    if (last && last.date === entry.entry_date) last.entries.push(entry)
    else groups.push({ date: entry.entry_date, entries: [entry] })
  }
  return groups
}

export function JournalModule({ isAdmin }: { isAdmin: boolean }) {
  const [entries, setEntries] = useState<JournalEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [moduleFilter, setModuleFilter] = useState('Alle')

  const load = useCallback(async () => {
    if (!supabase || !isAdmin) { setLoading(false); return }
    const { data, error: e } = await supabase.from('journal_entries')
      .select('id,created_at,entry_date,actor_name,module,message')
      .order('created_at', { ascending: false }).limit(300)
    if (e) setError(e.message); else { setError(''); setEntries((data ?? []) as JournalEntry[]) }
    setLoading(false)
  }, [isAdmin])

  useEffect(() => { void load() }, [load])

  if (!isAdmin) return <section className="module"><div className="module-heading"><div><p className="page-kicker">Journal</p><h1>Journal</h1></div></div><p className="todo-privacy-note">Das Journal ist nur für Eltern sichtbar.</p></section>

  const shown = entries.filter(entry => moduleFilter === 'Alle' || entry.module === moduleFilter)
  return <section className="module">
    <div className="module-heading"><div><p className="page-kicker">Journal</p><h1>Journal</h1></div><button className="round-action" onClick={() => void load()} aria-label="Journal aktualisieren">↻</button></div>
    <div className="todo-filters" role="group" aria-label="Modul filtern">
      {['Alle', ...Object.keys(icons)].map(name => <button key={name} type="button" className={`filter-chip ${moduleFilter === name ? 'active' : ''}`} onClick={() => setModuleFilter(name)}>{name}</button>)}
    </div>
    {error && <p className="inline-error">{error}</p>}
    {loading ? <p>Lädt …</p> : shown.length === 0
      ? <div className="todo-empty"><span aria-hidden="true">📖</span><strong>Noch keine Einträge</strong><p>Neue Aktivitäten erscheinen hier.</p></div>
      : groupByDate(shown).map(group => <div className="todo-group" key={group.date}>
        <h2>{new Date(`${group.date}T12:00:00`).toLocaleDateString('de-DE', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })}</h2>
        <div className="list">{group.entries.map(entry => <article className="todo-card journal-entry" key={entry.id}>
          <span className="journal-icon" aria-hidden="true">{icons[entry.module] ?? '•'}</span>
          <div><strong>{entry.actor_name}</strong> {entry.message}<small>{new Date(entry.created_at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} · {entry.module}</small></div>
        </article>)}</div>
      </div>)}
  </section>
}
