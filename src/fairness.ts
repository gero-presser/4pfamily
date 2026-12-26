export type Participation = 'nick' | 'bob' | 'both' | 'none'
export type Walk = { walk_date: string; participation: Participation }

export function counts(walks: Walk[], startDate?: string | null) {
  const inRange = startDate ? walks.filter((w) => w.walk_date >= startDate) : walks
  let nick = 0
  let bob = 0
  for (const walk of inRange) {
    if (walk.participation === 'nick' || walk.participation === 'both') nick++
    if (walk.participation === 'bob' || walk.participation === 'both') bob++
  }
  return { nick, bob }
}

export function recommendation(walks: Walk[], startDate?: string | null) {
  const { nick, bob } = counts(walks, startDate)
  if (nick === 0 && bob === 0) return { result: '?' as const, nick, bob, reason: 'Noch keine Grundlage' }
  if (nick === bob) return { result: '?' as const, nick, bob, reason: 'Beide gleich oft dabei' }
  if (nick < bob) return { result: 'Nick' as const, nick, bob, reason: `Nick war bisher ${bob - nick}-mal weniger dabei` }
  return { result: 'Bob' as const, nick, bob, reason: `Bob war bisher ${nick - bob}-mal weniger dabei` }
}
