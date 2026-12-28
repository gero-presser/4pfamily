import { describe, expect, it } from 'vitest'
import { foodContext, validSuggestion } from '../supabase/functions/generate-food-suggestion/helpers'

describe('Generierung des Essenstipps', () => {
  const dishes = [
    { name: 'Pizza', average_rating: 2.5, rating_count: 2 }
  ]

  it('übermittelt nur Gerichtnamen und zusammengefasste Bewertungen', () => {
    const dishWithId = { ...dishes[0], id: 'private-id' }
    const context = foodContext([dishWithId], [])
    expect(context.positive_examples).toEqual([dishes[0]])
    expect(context.negative_examples).toEqual([])
    expect(JSON.stringify(context)).not.toContain('private-id')
  })

  it('begrenzt die Eingaben und verwirft ungültige oder bereits vorhandene Gerichte', () => {
    const context = foodContext(Array(20).fill(dishes[0]), Array(35).fill('Alt'))
    expect(context.positive_examples).toHaveLength(10)
    expect(context.negative_examples).toHaveLength(10)
    expect(foodContext([], Array(35).fill('Alt')).recent).toHaveLength(30)
    expect(validSuggestion({ name: ' pizza ', reason: 'Gut' }, dishes)).toBeNull()
    expect(validSuggestion({ name: 'Pasta', reason: '' }, dishes)).toBeNull()
    expect(validSuggestion({ name: 'Pasta', reason: 123 }, dishes)).toBeNull()
    expect(validSuggestion({ name: 'Pasta', reason: Array(30).fill('lecker').join(' ') }, dishes)?.reason.split(' ')).toHaveLength(25)
  })

  it('teilt wenige Beispiele ohne Wiederholungen in positive und negative Gruppen', () => {
    const examples = ['A', 'B', 'C'].map((name, i) => ({ name, average_rating: 5 - i, rating_count: 1 }))
    const context = foodContext(examples, [])
    expect(context.positive_examples.map(dish => dish.name)).toEqual(['A', 'B'])
    expect(context.negative_examples.map(dish => dish.name)).toEqual(['C'])
  })
})
