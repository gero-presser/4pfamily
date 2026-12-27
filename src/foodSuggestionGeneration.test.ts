import { describe, expect, it } from 'vitest'
import { foodContext, validSuggestion } from '../supabase/functions/generate-food-suggestion/helpers'

describe('Generierung des Essenstipps', () => {
  const dishes = [
    { name: 'Pizza', average_rating: 2.5, rating_count: 2 },
    { name: 'Sushi', average_rating: null, rating_count: 0 }
  ]

  it('übermittelt nur Gerichtnamen und zusammengefasste Bewertungen', () => {
    const dishWithId = { ...dishes[0], id: 'private-id' }
    const context = foodContext([dishWithId], [])
    expect(context.dishes).toEqual([dishes[0]])
    expect(JSON.stringify(context)).not.toContain('private-id')
  })

  it('begrenzt die Eingaben und verwirft ungültige oder bereits vorhandene Gerichte', () => {
    expect(foodContext(Array(130).fill(dishes[0]), Array(35).fill('Alt')).dishes).toHaveLength(120)
    expect(foodContext([], Array(35).fill('Alt')).recent).toHaveLength(30)
    expect(validSuggestion({ name: ' pizza ', reason: 'Gut' }, dishes)).toBeNull()
    expect(validSuggestion({ name: 'Pasta', reason: '' }, dishes)).toBeNull()
    expect(validSuggestion({ name: 'Pasta', reason: 123 }, dishes)).toBeNull()
    expect(validSuggestion({ name: 'Pasta', reason: Array(30).fill('lecker').join(' ') }, dishes)?.reason.split(' ')).toHaveLength(25)
  })
})
