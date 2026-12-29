import type { SupabaseClient } from '@supabase/supabase-js'
import { fill, greetings, reactions, stageNames, dailyEvents, type GreetingContext, type ReactionContext } from './petContent'

export type ActionType = 'feed' | 'cuddle' | 'rest' | 'play'
export type Mood = 'enthusiastic' | 'content' | 'calm' | 'tired'
export type PetNeeds = { food: number; affection: number; energy: number; curiosity: number }
export type Personality = { adventure_score: number; trust_score: number; comfort_score: number; calmness_score: number }
export type PetRow = PetNeeds & Personality & { id: string; name: string; created_on: string; stage: number; active_days: number; version: number }
export type PetEventRow = { event_type: 'hatched' | 'renamed' | 'daily' | 'auto_care' | 'stage_up' | 'discovery' | 'story'; event_date: string; event_data: Record<string, unknown> }
export type PetState = {
  pet: PetRow | null
  today: string
  age_days?: number
  my_acted_today?: boolean
  member_count?: number
  acted_today?: { user_id: string; name: string | null; action_type: ActionType }[]
  recent_actions?: { name: string | null; action_type: ActionType; action_date: string }[]
  relationship?: { active_days: number; feed_count: number; cuddle_count: number; rest_count: number; play_count: number; relationship_level: number; last_interaction: string | null } | null
  inventory?: { item_type: string; discovered_at: string; name: string | null }[]
  stories?: { story_type: string; current_step: number; completed: boolean }[]
  events?: PetEventRow[]
}

export const needKeys = ['food', 'affection', 'energy', 'curiosity'] as const
export const actionTypes: ActionType[] = ['feed', 'cuddle', 'rest', 'play']
export const stageRequirements = [
  { stage: 1, day: 1, activeDays: 0 }, { stage: 2, day: 7, activeDays: 4 }, { stage: 3, day: 21, activeDays: 12 },
  { stage: 4, day: 45, activeDays: 25 }, { stage: 5, day: 90, activeDays: 50 }
] as const
export const relationshipThresholds = [1, 5, 15, 35, 75] as const

export function moodFor(needs: PetNeeds): Mood {
  const average = (needs.food + needs.affection + needs.energy + needs.curiosity) / 4
  return average >= 80 ? 'enthusiastic' : average >= 60 ? 'content' : average >= 40 ? 'calm' : 'tired'
}

export function nextStage(pet: Pick<PetRow, 'stage' | 'active_days'>, ageDays: number) {
  const next = stageRequirements.find(r => r.stage === pet.stage + 1)
  if (!next) return null
  return { ...next, name: stageNames[next.stage], daysLeft: Math.max(0, next.day - ageDays), activeDaysLeft: Math.max(0, next.activeDays - pet.active_days) }
}

export function nextRelationshipStep(activeDays: number) {
  const next = relationshipThresholds.find(t => t > activeDays)
  return next === undefined ? null : next - activeDays
}

export function preferredAction(rel: NonNullable<PetState['relationship']>): ActionType | null {
  const counts: [ActionType, number][] = [['feed', rel.feed_count], ['cuddle', rel.cuddle_count], ['rest', rel.rest_count], ['play', rel.play_count]]
  const best = counts.reduce((a, b) => (b[1] > a[1] ? b : a))
  return best[1] > 0 ? best[0] : null
}

const hash = (text: string) => [...text].reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) | 0, 7) >>> 0

export function pickGreeting(state: PetState, userName: string): string {
  const pet = state.pet
  if (!pet) return ''
  const ctx: GreetingContext = {
    userName, petName: pet.name, level: state.relationship?.relationship_level ?? 0,
    hasItems: (state.inventory?.length ?? 0) > 0, hasStory: (state.stories ?? []).some(s => !s.completed),
    actedToday: Boolean(state.my_acted_today), stage: pet.stage, mood: moodFor(pet), activeDays: pet.active_days
  }
  const pool = greetings.filter(g => !g.when || g.when(ctx))
  const chosen = pool[hash(`${state.today}|${userName}`) % pool.length]
  return fill(chosen.text, { user: userName, pet: pet.name, days: pet.active_days })
}

export function pickReaction(state: PetState, lastAction?: ActionType): string {
  const pet = state.pet
  if (!pet) return ''
  const ctx: ReactionContext = {
    needs: pet, mood: moodFor(pet), stage: pet.stage, actedToday: Boolean(state.my_acted_today),
    membersActedToday: state.acted_today?.length ?? 0, hasItems: (state.inventory?.length ?? 0) > 0, lastAction
  }
  if (lastAction) return reactions.find(r => r.when(ctx) && !r.when({ ...ctx, lastAction: undefined }))?.text ?? 'Danke!'
  const pool = reactions.filter(r => r.when(ctx))
  return pool[hash(`${state.today}|${pet.version}`) % pool.length].text
}

export function dailyEventText(index: number, petName: string) {
  return fill(dailyEvents[((index % dailyEvents.length) + dailyEvents.length) % dailyEvents.length], { name: petName })
}

export function statusLine(state: PetState | null) {
  if (!state?.pet) return { title: 'Ein Ei wartet …', hint: 'Schlüpfen lassen' }
  const mood = moodFor(state.pet)
  const title = { enthusiastic: `${state.pet.name} ist begeistert!`, content: `${state.pet.name} ist zufrieden!`, calm: `${state.pet.name} ist ruhig.`, tired: `${state.pet.name} ist müde.` }[mood]
  return { title, hint: state.my_acted_today ? 'Heute schon gekümmert ✓' : 'Dein Zug ist noch offen.' }
}

export class PetError extends Error {}
const errorMessages: Record<string, string> = {
  already_acted_today: 'Du hast heute schon etwas getan. Morgen geht es weiter!',
  not_authorized: 'Dafür fehlt dir die Berechtigung.',
  invalid_name: 'Der Name muss 1 bis 24 Zeichen lang sein.',
  invalid_action: 'Diese Aktion gibt es nicht.',
  pet_not_found: 'Das Wesen wurde nicht gefunden.'
}
export function petErrorText(error: unknown) {
  const message = error && typeof error === 'object' && 'message' in error ? String((error as { message?: unknown }).message) : ''
  const known = Object.keys(errorMessages).find(key => message.includes(key))
  return known ? errorMessages[known] : 'Das hat leider nicht geklappt. Bitte versuche es erneut.'
}

async function rpc(client: SupabaseClient, fn: string, args?: Record<string, unknown>): Promise<PetState> {
  const { data, error } = await client.rpc(fn, args)
  if (error) throw new PetError(petErrorText(error))
  return data as PetState
}
export const loadPet = (client: SupabaseClient) => rpc(client, 'pet_get_state')
export const hatchPet = (client: SupabaseClient, name: string) => rpc(client, 'pet_hatch', { p_name: name })
export const renamePet = (client: SupabaseClient, petId: string, name: string) => rpc(client, 'pet_rename', { p_pet_id: petId, p_name: name })
export const performPetAction = (client: SupabaseClient, petId: string, action: ActionType) => rpc(client, 'perform_pet_action', { p_pet_id: petId, p_action_type: action })

export function validatePetName(name: string) {
  const clean = name.trim()
  return clean.length >= 1 && clean.length <= 24 ? '' : 'Der Name muss 1 bis 24 Zeichen lang sein.'
}

