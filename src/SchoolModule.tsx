import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from './supabaseClient'
import {
  berlinToday, daysUntil, formatDaysUntil, schoolEventIcons, schoolSoonDays, deleteSchoolEvent, filterSchoolEvents, formatSchoolDate, listSchoolChildren, listSchoolEvents,
  saveSchoolEvent, schoolEventTypes, schoolSubjects, validateSchoolInput,
  type SchoolEvent, type SchoolEventType, type SchoolView
} from './school'

type Props = {
  member: { name: string; role: 'admin' | 'reader' } | null
  userId: string | null
  notify: (text: string) => void
  onChanged: () => void
}
type Child = { id: string; name: string }
type Form = { child_id: string; event_type: SchoolEventType | ''; subject: string; event_date: string; note: string }

const errorText = (x: unknown) => x && typeof x === 'object' && 'message' in x ? String((x as { message?: unknown }).message) : 'Unbekannter Fehler'
const emptyForm = (childId: string): Form => ({ child_id: childId, event_type: '', subject: '', event_date: '', note: '' })

export function SchoolModule({ member, userId, notify, onChanged }: Props) {
  const isParent = member?.role === 'admin'
  const [view, setView] = useState<SchoolView>('upcoming')
  const [events, setEvents] = useState<SchoolEvent[]>([])
  const [children, setChildren] = useState<Child[]>(!isParent && userId && member ? [{ id: userId, name: member.name }] : [])
  const [childFilter, setChildFilter] = useState('all')
  const [subjectFilter, setSubjectFilter] = useState('all')
  const [form, setForm] = useState<Form | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)
  const today = berlinToday()
  const activeView: SchoolView = isParent ? view : 'upcoming'

  const load = useCallback(async () => {
    if (!supabase) return
    try {
      setEvents(await listSchoolEvents(supabase, activeView, berlinToday()))
      setError('')
    } catch (x) { setError(errorText(x)) } finally { setLoading(false) }
  }, [activeView])

  useEffect(() => { void load() }, [load])
  useEffect(() => {
    if (!isParent || !supabase) return
    listSchoolChildren(supabase).then(setChildren).catch(x => setError(errorText(x)))
  }, [isParent])

  const childName = useMemo(() => Object.fromEntries(children.map(c => [c.id, c.name])), [children])
  const visible = filterSchoolEvents(events, { view: activeView, today, childId: isParent ? childFilter : 'all', subject: subjectFilter })

  const openNew = () => {
    setEditingId(null); setFormError('')
    setForm(emptyForm(isParent ? (childFilter !== 'all' ? childFilter : '') : userId ?? ''))
  }
  const openEdit = (e: SchoolEvent) => {
    setEditingId(e.id); setFormError('')
    setForm({ child_id: e.child_id, event_type: e.event_type, subject: e.subject, event_date: e.event_date, note: e.note ?? '' })
  }
  const close = () => { setForm(null); setEditingId(null); setFormError('') }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!supabase || !form) return
    const input = { child_id: isParent ? form.child_id : userId ?? '', event_type: form.event_type as SchoolEventType, subject: form.subject, event_date: form.event_date, note: form.note.trim() || null }
    const invalid = validateSchoolInput(input)
    if (invalid) { setFormError(invalid); return }
    setSaving(true)
    try {
      await saveSchoolEvent(supabase, input, editingId ?? undefined)
      close(); await load(); onChanged(); notify(editingId ? 'Termin gespeichert' : 'Termin angelegt')
    } catch (x) { setFormError(errorText(x)) } finally { setSaving(false) }
  }

  const remove = async (event: SchoolEvent) => {
    if (!supabase || !confirm('Termin wirklich löschen?')) return
    try {
      await deleteSchoolEvent(supabase, event.id)
      if (editingId === event.id) close()
      await load(); onChanged(); notify('Termin gelöscht')
    } catch (x) { setError(errorText(x)) }
  }

  return <section className="module">
    <div className="module-heading"><div><p className="page-kicker">Schule</p><h1>Schule</h1></div>
      <button className="round-action" onClick={form ? close : openNew} aria-label="Termin hinzufügen">＋</button></div>
    {isParent && <div className="school-tabs" role="tablist">
      {(['upcoming', 'archive'] as const).map(v => <button key={v} role="tab" aria-selected={view === v} className={view === v ? 'active' : ''} onClick={() => setView(v)}>{v === 'upcoming' ? 'Anstehend' : 'Archiv'}</button>)}
    </div>}
    {isParent && <label className="from-filter">Kind <select value={childFilter} onChange={e => setChildFilter(e.target.value)}><option value="all">Alle Kinder</option>{children.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
    <label className="from-filter">Fach <select value={subjectFilter} onChange={e => setSubjectFilter(e.target.value)}><option value="all">Alle Fächer</option>{schoolSubjects.map(s => <option key={s}>{s}</option>)}</select></label>
    {error && <p className="inline-error">{error}</p>}
    {form && <form className="composer soft-card" onSubmit={submit}>
      {isParent
        ? <label>Für<select value={form.child_id} onChange={e => setForm({ ...form, child_id: e.target.value })} required><option value="">Bitte wählen</option>{children.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        : <label>Für<input value={member?.name ?? ''} readOnly /></label>}
      <div className="form-row">
        <label>Typ<select value={form.event_type} onChange={e => setForm({ ...form, event_type: e.target.value as SchoolEventType })} required><option value="">Bitte wählen</option>{schoolEventTypes.map(t => <option key={t}>{t}</option>)}</select></label>
        <label>Datum<input type="date" lang="de-DE" value={form.event_date} min={isParent ? undefined : today} onChange={e => setForm({ ...form, event_date: e.target.value })} required /></label>
      </div>
      {form.event_date && <p className="todo-privacy-note">{formatSchoolDate(form.event_date)}</p>}
      <label>Schulfach<select value={form.subject} onChange={e => setForm({ ...form, subject: e.target.value })} required><option value="">Bitte wählen</option>{schoolSubjects.map(s => <option key={s}>{s}</option>)}</select></label>
      <textarea placeholder="Bemerkung" aria-label="Bemerkung" value={form.note} maxLength={1000} onChange={e => setForm({ ...form, note: e.target.value })} />
      {formError && <p className="inline-error">{formError}</p>}
      <button className="primary-button" disabled={saving}>{saving ? 'Wird gespeichert…' : editingId ? 'Aktualisieren' : 'Hinzufügen'}</button>
      {editingId && <button type="button" className="secondary-button" onClick={close}>Abbrechen</button>}
    </form>}
    {loading ? <p className="school-hint">Lade Termine…</p> : visible.length === 0
      ? <div className="todo-empty"><span aria-hidden="true">🎓</span>
        <strong>{activeView === 'upcoming' ? 'Keine anstehenden Schultermine.' : 'Keine vergangenen Schultermine vorhanden.'}</strong>
        {activeView === 'upcoming' && isParent && <button className="primary-button" onClick={openNew}>Termin anlegen</button>}</div>
      : <div className="wish-list">{visible.map(e => {
        const days = daysUntil(today, e.event_date)
        const soon = activeView === 'upcoming' && days <= schoolSoonDays
        const name = childName[e.child_id] ?? 'Kind'
        return <article key={e.id} className={`wish-card school-card ${soon ? 'soon' : ''}`} onClick={() => openEdit(e)}>
          <div className={`wish-icon school-${e.event_type}`}><span aria-hidden="true">{schoolEventIcons[e.event_type]}</span></div>
          <div>
            <div className="school-title"><strong>{e.subject}</strong>{isParent && <span className={`child-chip child-${name.toLowerCase()}`}><i />{name}</span>}</div>
            <p><span>{formatSchoolDate(e.event_date)}</span> · <span>{e.event_type}</span></p>
            {activeView === 'upcoming' && <span className={`days-badge ${soon ? 'soon' : ''}`}>{formatDaysUntil(days)}</span>}
            {e.note && <small>{e.note}</small>}
          </div>
          <button className="archive" onClick={ev => { ev.stopPropagation(); void remove(e) }} aria-label="Löschen">⌫</button>
        </article>
      })}</div>}
  </section>
}
