import { describe, expect, it } from 'vitest'
import { recommendation } from './fairness'

const walks = (participations: Array<'nick' | 'bob' | 'both' | 'none'>) =>
  participations.map((participation, i) => ({ walk_date: `2026-01-${String(i + 1).padStart(2, '0')}`, participation }))

describe('Hunderunden-Empfehlung', () => {
  it('empfiehlt Nick bei 3/5', () => {
    expect(recommendation(walks(['nick', 'bob', 'none', 'nick', 'bob', 'both', 'none', 'bob', 'bob']), '2026-01-01').result).toBe('Nick')
  })
  it('zeigt bei Gleichstand ?', () => {
    expect(recommendation(walks(['nick', 'bob']), '2026-01-01').result).toBe('?')
  })
  it('ändert both und none den Abstand nicht', () => {
    expect(recommendation(walks(['both', 'none']), '2026-01-01')).toMatchObject({ nick: 1, bob: 1, result: '?' })
  })
  it('zeigt bei leerer Historie ?', () => {
    expect(recommendation([], null)).toMatchObject({ result: '?', reason: 'Noch keine Grundlage' })
  })
})
