import { readFileSync } from 'node:fs'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { PetCharacter, PetEgg, type PetAnimation } from './PetCharacter'
import { moodFor, nextRelationshipStep, nextStage, pickGreeting, pickReaction, statusLine, validatePetName, type PetRow, type PetState } from './pet'
import { baseItemKeys, dailyEvents, greetings, reactions, stories } from './petContent'

const pet: PetRow = {
  id: 'p', name: 'Fluffy', created_on: '2026-01-01', stage: 1, active_days: 0, version: 1,
  food: 75, affection: 75, energy: 75, curiosity: 75, adventure_score: 0, trust_score: 0, comfort_score: 0, calmness_score: 0
}
const state = (patch: Partial<PetState> = {}): PetState => ({ pet, today: '2026-01-02', age_days: 2, my_acted_today: false, ...patch })

describe('Inhalte', () => {
  it('erfüllt die Mindestmengen', () => {
    expect(dailyEvents.length).toBeGreaterThanOrEqual(30)
    expect(baseItemKeys.length).toBeGreaterThanOrEqual(15)
    expect(Object.keys(stories).length).toBeGreaterThanOrEqual(5)
    expect(greetings.length).toBeGreaterThanOrEqual(20)
    expect(reactions.length).toBeGreaterThanOrEqual(20)
    for (const s of Object.values(stories)) expect(s.steps).toHaveLength(4)
  })
})

describe('Spiellogik im Client', () => {
  it('berechnet die Stimmung an den Grenzen', () => {
    const m = (v: number) => moodFor({ food: v, affection: v, energy: v, curiosity: v })
    expect([m(100), m(80), m(79), m(60), m(59), m(40), m(39), m(20)]).toEqual(['enthusiastic', 'enthusiastic', 'content', 'content', 'calm', 'calm', 'tired', 'tired'])
  })
  it('zeigt die nächste Stufe und Beziehungsstufe', () => {
    expect(nextStage({ stage: 1, active_days: 1 }, 3)).toMatchObject({ stage: 2, daysLeft: 4, activeDaysLeft: 3 })
    expect(nextStage({ stage: 5, active_days: 99 }, 200)).toBeNull()
    expect(nextRelationshipStep(0)).toBe(1)
    expect(nextRelationshipStep(75)).toBeNull()
  })
  it('validiert Namen', () => {
    expect(validatePetName('')).toBeTruthy()
    expect(validatePetName('x'.repeat(25))).toBeTruthy()
    expect(validatePetName('Fluffy')).toBe('')
  })
  it('behauptet in Begrüßungen keine nicht stattgefundenen Ereignisse', () => {
    const text = pickGreeting(state(), 'Gero')
    expect(text).toContain('Gero')
    expect(text.toLowerCase()).not.toMatch(/gefunden|entdeckt/)
    expect(pickReaction(state(), 'feed')).toBeTruthy()
  })
  it('liefert die Kachel-Statusmeldung', () => {
    expect(statusLine(state()).hint).toBe('Dein Zug ist noch offen.')
    expect(statusLine(state({ my_acted_today: true })).hint).toBe('Heute schon gekümmert ✓')
    expect(statusLine(null).hint).toBeTruthy()
  })
})

describe('Darstellung', () => {
  const animations: PetAnimation[] = ['idle', 'hop', 'sleep', 'look', 'feed', 'cuddle', 'play', 'levelup']
  it('rendert alle Stufen, Stimmungen und Animationen', () => {
    for (const stage of [1, 2, 3, 4, 5]) for (const mood of ['enthusiastic', 'content', 'calm', 'tired'] as const) for (const animation of animations) {
      const html = renderToString(<PetCharacter stage={stage} mood={mood} personality={pet} animation={animation} size={64} />)
      expect(html).toContain(`pet-anim-${animation}`)
      expect(html).toContain(`pet-stage-${stage}`)
    }
    expect(renderToString(<PetEgg size={64} hatching />)).toContain('pet-egg-hatching')
  })
  it('berücksichtigt prefers-reduced-motion und vermeidet horizontale Überläufe', () => {
    const css = readFileSync('src/styles.css', 'utf8')
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)[^]*\.pet-svg \*[^]*animation:none/)
    expect(css).toMatch(/\.pet-module \{[^}]*overflow-x:clip/)
    expect(css).toMatch(/\.pet-stage \.pet-svg \{[^}]*max-width:100%/)
  })
  it('bindet die Kachel in die Startseite ein', () => {
    const app = readFileSync('src/App.tsx', 'utf8')
    expect(app).toContain("setArea('pet')")
    expect(app).toContain("setArea('school')")
    expect(app).toContain("setArea('food')")
  })
})
