import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from './supabaseClient'
import { PetCharacter, PetEgg, type PetAnimation } from './PetCharacter'
import {
  actionTypes, dailyEventText, hatchPet, loadPet, moodFor, needKeys, nextRelationshipStep, nextStage, performPetAction, petErrorText,
  pickGreeting, pickReaction, preferredAction, renamePet, validatePetName, type ActionType, type PetEventRow, type PetState
} from './pet'
import {
  actionIcons, actionLabels, actionPast, autoCareText, fill, items, moodLabels, needColors, needIcons, needLabels,
  relationshipLabels, stageNames, stories, traitLabels
} from './petContent'

type Props = {
  member: { name: string; role: 'admin' | 'reader' } | null
  notify: (text: string) => void
  onState: (state: PetState) => void
}
type Tab = 'diary' | 'discoveries' | 'development'

const reactionAnimation: Record<ActionType, PetAnimation> = { feed: 'feed', cuddle: 'cuddle', rest: 'sleep', play: 'play' }
const dateLabel = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' })
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

export function eventText(event: PetEventRow, petName: string): string {
  const data = event.event_data
  switch (event.event_type) {
    case 'hatched': return `${petName} ist aus dem Ei geschlüpft!`
    case 'renamed': return `Das Wesen heißt jetzt ${String(data.name ?? petName)}.`
    case 'daily': return dailyEventText(Number(data.index ?? 0), petName)
    case 'auto_care': return autoCareText(Number(data.missing ?? 0), Number(data.applied ?? 0))
    case 'stage_up': return `${petName} hat eine neue Entwicklungsstufe erreicht: ${stageNames[Number(data.stage)] ?? ''}!`
    case 'discovery': return `${petName} hat etwas entdeckt: ${items[String(data.item)]?.label ?? 'einen besonderen Gegenstand'}.`
    case 'story': {
      const story = stories[String(data.story)]
      return story ? fill(story.steps[Math.min(3, Math.max(0, Number(data.step) - 1))], { name: petName }) : ''
    }
  }
}

export function PetModule({ member, notify, onState }: Props) {
  const [state, setState] = useState<PetState | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState<Tab>('diary')
  const [reaction, setReaction] = useState<{ animation: PetAnimation; text: string } | null>(null)
  const [ambient, setAmbient] = useState<PetAnimation>('idle')
  const [name, setName] = useState('')
  const [hatching, setHatching] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const timer = useRef<number | undefined>(undefined)

  const apply = useCallback((next: PetState) => { setState(next); onState(next) }, [onState])
  const load = useCallback(async () => {
    if (!supabase) return
    try { apply(await loadPet(supabase)); setError('') } catch (x) { setError(petErrorText(x)) } finally { setLoading(false) }
  }, [apply])

  useEffect(() => { void load() }, [load])
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') void load() }
    document.addEventListener('visibilitychange', refresh)
    const interval = window.setInterval(refresh, 60000)
    return () => { document.removeEventListener('visibilitychange', refresh); window.clearInterval(interval) }
  }, [load])
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const pet = state?.pet ?? null
  const mood = pet ? moodFor(pet) : 'content'
  const sleepy = new Date().getHours() >= 22 || new Date().getHours() < 6

  useEffect(() => {
    if (!pet) return
    const cycle = window.setInterval(() => {
      setAmbient(mood === 'enthusiastic' && Math.random() < 0.5 ? 'hop' : 'look')
      window.setTimeout(() => setAmbient('idle'), 2600)
    }, 9000)
    return () => window.clearInterval(cycle)
  }, [pet, mood])

  const flash = (animation: PetAnimation, text: string) => {
    setReaction({ animation, text })
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setReaction(null), 3500)
  }

  const hatch = async () => {
    if (!supabase || busy) return
    const problem = validatePetName(name)
    if (problem) { setError(problem); return }
    setBusy(true); setHatching(true); setError('')
    try {
      const [next] = await Promise.all([hatchPet(supabase, name.trim()), wait(1600)])
      apply(next)
      notify(`${next.pet?.name ?? 'Das Wesen'} ist geschlüpft!`)
    } catch (x) { setError(petErrorText(x)) } finally { setBusy(false); setHatching(false) }
  }

  const act = async (action: ActionType) => {
    if (!supabase || !pet || busy || state?.my_acted_today) return
    setBusy(true); setError('')
    try {
      const before = state
      const next = await performPetAction(supabase, pet.id, action)
      apply(next)
      const stageUp = (next.pet?.stage ?? 1) > pet.stage
      const found = (next.inventory?.length ?? 0) > (before?.inventory?.length ?? 0)
      flash(stageUp ? 'levelup' : reactionAnimation[action], pickReaction(next, action))
      if (stageUp) notify(`${pet.name} hat eine neue Entwicklungsstufe erreicht.`)
      else if (found) notify(`${pet.name} hat etwas entdeckt!`)
    } catch (x) {
      setError(petErrorText(x))
      void load()
    } finally { setBusy(false) }
  }

  const rename = async (value: string) => {
    if (!supabase || !pet) return
    const problem = validatePetName(value)
    if (problem) { setError(problem); return }
    try { apply(await renamePet(supabase, pet.id, value.trim())); setRenaming(false); setError('') } catch (x) { setError(petErrorText(x)) }
  }

  const greeting = useMemo(() => (state && member ? pickGreeting(state, member.name) : ''), [state, member])
  const bubble = reaction?.text ?? (state?.my_acted_today ? pickReaction(state, undefined) : greeting)

  if (loading) return <section className="pet-module"><p className="page-kicker">4P Pet</p><p className="pet-hint" role="status">Lade …</p></section>
  if (!state) return <section className="pet-module"><p className="page-kicker">4P Pet</p><p className="inline-error" role="alert">{error || 'Nicht verfügbar.'}</p><button className="pet-primary" onClick={() => { setLoading(true); void load() }}>Erneut versuchen</button></section>

  if (!pet) {
    return (
      <section className="pet-module pet-intro">
        <p className="page-kicker">4P Pet</p>
        <h1>Ein geheimnisvolles Ei</h1>
        <p className="pet-hint">Das Ei gehört der ganzen Familie. Schlüpft es, kümmert ihr euch gemeinsam um das neue Wesen.</p>
        <div className="pet-stage pet-stage-egg"><PetEgg size={200} hatching={hatching} /></div>
        <label className="pet-name-field">Name des Wesens
          <input value={name} maxLength={24} onChange={e => setName(e.target.value)} placeholder="z. B. Fluffy" autoComplete="off" disabled={busy} />
        </label>
        {error && <p className="inline-error" role="alert">{error}</p>}
        <button className="pet-primary" onClick={hatch} disabled={busy || !name.trim()}>{hatching ? 'Es knackt …' : 'Schlüpfen lassen'}</button>
      </section>
    )
  }

  const stage = nextStage(pet, state.age_days ?? 1)
  const acted = state.acted_today ?? []
  const animation: PetAnimation = reaction?.animation ?? (sleepy && !state.my_acted_today && mood === 'tired' ? 'sleep' : ambient)
  const rel = state.relationship

  return (
    <section className="pet-module">
      <p className="page-kicker">4P Pet</p>
      <header className="pet-header">
        <div className="pet-title">
          {renaming ? <RenameForm initial={pet.name} onSave={rename} onCancel={() => setRenaming(false)} /> : (
            <h1>{pet.name} <button className="pet-icon-button" onClick={() => setRenaming(true)} aria-label="Namen ändern">✎</button></h1>
          )}
          <div className="pet-chips" aria-label="Status">
            <span>Tag {state.age_days}</span><span>Stufe {pet.stage}: {stageNames[pet.stage]}</span><span className={`pet-mood mood-${mood}`}>{moodLabels[mood]}</span>
          </div>
        </div>
      </header>

      <div className={`pet-stage pet-stage-${mood}`}>
        <PetCharacter stage={pet.stage} mood={mood} personality={pet} animation={animation} size={250} label={`${pet.name}, ${moodLabels[mood]}`} />
      </div>
      <p className="pet-bubble" role="status" aria-live="polite">{bubble}</p>
      {error && <p className="inline-error" role="alert">{error}</p>}

      <div className="pet-needs">
        {needKeys.map(key => (
          <div key={key} className="pet-need">
            <span aria-hidden="true">{needIcons[key]}</span>
            <div className="pet-need-bar" role="progressbar" aria-label={needLabels[key]} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pet[key]}>
              <i style={{ width: `${pet[key]}%`, background: needColors[key] }} />
            </div>
            <strong>{needLabels[key]} <b>{pet[key]}</b></strong>
          </div>
        ))}
      </div>

      <div className="pet-actions">
        {actionTypes.map(action => (
          <button key={action} className="pet-action" onClick={() => act(action)} disabled={busy || Boolean(state.my_acted_today)}>
            <span aria-hidden="true">{actionIcons[action]}</span>{actionLabels[action]}
          </button>
        ))}
      </div>
      <p className="pet-hint pet-day-note">
        {state.my_acted_today ? 'Heute schon gekümmert ✓ Morgen darfst du wieder.' : 'Dein heutiger Zug ist noch offen.'}
        {acted.length > 0 && ` Heute ${acted.length === 1 ? 'hat sich schon 1 Familienmitglied' : `haben sich schon ${acted.length} Familienmitglieder`} gekümmert.`}
      </p>

      <div className="school-tabs pet-tabs" role="tablist">
        {([['diary', 'Tagebuch'], ['discoveries', 'Entdeckungen'], ['development', 'Entwicklung']] as const).map(([key, text]) => (
          <button key={key} role="tab" aria-selected={tab === key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>{text}</button>
        ))}
      </div>

      {tab === 'diary' && (
        <div className="pet-panel">
          <h2>Ereignisse</h2>
          <ul className="pet-list">
            {(state.events ?? []).map((event, index) => <li key={index}><small>{dateLabel(event.event_date)}</small>{eventText(event, pet.name)}</li>)}
          </ul>
          <h2>Letzte Aktionen</h2>
          {(state.recent_actions ?? []).length === 0 ? <p className="pet-hint">Noch keine Aktionen.</p> : (
            <ul className="pet-list">
              {(state.recent_actions ?? []).map((a, index) => <li key={index}><small>{dateLabel(a.action_date)}</small>{a.name ?? 'Jemand'} {actionPast[a.action_type]}.</li>)}
            </ul>
          )}
        </div>
      )}

      {tab === 'discoveries' && (
        <div className="pet-panel">
          <h2>Gefundene Gegenstände</h2>
          {(state.inventory ?? []).length === 0 ? <p className="pet-hint">Beim Spielen kann {pet.name} kleine Schätze entdecken.</p> : (
            <ul className="pet-items">
              {(state.inventory ?? []).map((item, index) => (
                <li key={index}><span aria-hidden="true">{items[item.item_type]?.icon ?? '❔'}</span><strong>{items[item.item_type]?.label ?? item.item_type}</strong><small>{item.name ? `von ${item.name}` : 'von der Familie'}</small></li>
              ))}
            </ul>
          )}
          <h2>Kleine Geschichten</h2>
          {(state.stories ?? []).length === 0 ? <p className="pet-hint">Manche Entdeckungen starten eine mehrtägige Geschichte.</p> : (
            (state.stories ?? []).map(s => {
              const story = stories[s.story_type]
              if (!story) return null
              return (
                <article key={s.story_type} className="pet-story">
                  <h3>{story.title} <small>{s.completed ? 'abgeschlossen' : `Schritt ${s.current_step} von 4`}</small></h3>
                  <ol>{story.steps.slice(0, s.current_step).map((text, i) => <li key={i}>{fill(text, { name: pet.name })}</li>)}</ol>
                  {!s.completed && <p className="pet-hint">Die Geschichte geht weiter, sobald sich die Familie am nächsten Tag kümmert.</p>}
                </article>
              )
            })
          )}
        </div>
      )}

      {tab === 'development' && (
        <div className="pet-panel">
          <h2>{stageNames[pet.stage]} · Stufe {pet.stage} von 5</h2>
          <p className="pet-hint">{state.pet?.active_days} aktive Familientage</p>
          {stage ? (
            <p>Nächste Stufe „{stage.name}“: noch {stage.daysLeft} {stage.daysLeft === 1 ? 'Tag' : 'Tage'} Zeit und {stage.activeDaysLeft} aktive {stage.activeDaysLeft === 1 ? 'Familientag' : 'Familientage'}.</p>
          ) : <p>{pet.name} hat die höchste Stufe erreicht. 🌟</p>}
          <h3>Persönlichkeit</h3>
          <div className="pet-traits">
            {(['adventure_score', 'trust_score', 'comfort_score', 'calmness_score'] as const).map(key => {
              const max = Math.max(10, pet.adventure_score, pet.trust_score, pet.comfort_score, pet.calmness_score)
              return <div key={key}><span>{traitLabels[key]}</span><div className="pet-need-bar"><i style={{ width: `${(pet[key] / max) * 100}%`, background: '#2563EB' }} /></div><b>{pet[key]}</b></div>
            })}
          </div>
          <h3>Deine Beziehung</h3>
          {rel ? (
            <p>{relationshipLabels[rel.relationship_level]} · {rel.active_days} gemeinsame {rel.active_days === 1 ? 'Tag' : 'Tage'}
              {preferredAction(rel) && ` · Lieblingsaktion: ${actionLabels[preferredAction(rel)!]}`}
              {nextRelationshipStep(rel.active_days) !== null && ` · Noch ${nextRelationshipStep(rel.active_days)} bis zur nächsten Stufe`}</p>
          ) : <p className="pet-hint">Mach deine erste Aktion, dann lernt ihr euch kennen. Beziehungen sind privat und kein Wettbewerb.</p>}
        </div>
      )}
    </section>
  )
}

function RenameForm({ initial, onSave, onCancel }: { initial: string; onSave: (value: string) => void; onCancel: () => void }) {
  const [value, setValue] = useState(initial)
  return (
    <form className="pet-rename" onSubmit={e => { e.preventDefault(); onSave(value) }}>
      <input value={value} maxLength={24} onChange={e => setValue(e.target.value)} aria-label="Name des Wesens" autoFocus />
      <button type="submit" className="pet-icon-button" aria-label="Speichern">✓</button>
      <button type="button" className="pet-icon-button" onClick={onCancel} aria-label="Abbrechen">✕</button>
    </form>
  )
}

