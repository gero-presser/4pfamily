export type Dish = { name: string; average_rating: number | null; rating_count: number }

export function foodContext(dishes: Dish[], recent: string[]) {
  return {
    dishes: dishes.slice(0, 120).map(({ name, average_rating, rating_count }) => ({ name, average_rating, rating_count })),
    recent: recent.slice(0, 30)
  }
}

export function validSuggestion(value: unknown, dishes: { name: string }[]) {
  if (!value || typeof value !== 'object' || !('name' in value) || !('reason' in value)) return null
  if (typeof value.name !== 'string' || typeof value.reason !== 'string') return null
  const name = value.name.trim()
  const reason = value.reason.trim().split(/\s+/).slice(0, 25).join(' ').slice(0, 300).trim()
  if (!name || name.length > 120 || !reason) return null
  const normalized = name.toLocaleLowerCase('de')
  if (dishes.some(dish => dish.name.trim().toLocaleLowerCase('de') === normalized)) return null
  return { name, reason }
}
