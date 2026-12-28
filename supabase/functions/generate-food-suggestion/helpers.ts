export type Dish = { name: string; average_rating: number; rating_count: number }

export async function openAiErrorCode(response: Response): Promise<string> {
  const allowed = ['invalid_api_key', 'insufficient_quota', 'rate_limit_exceeded', 'model_not_found', 'context_length_exceeded', 'invalid_request_error', 'authentication_error', 'permission_denied', 'server_error', 'billing_not_active', 'organization_deactivated']
  if (!response.body) return 'nicht_lesbar'
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let bytes = 0
  let text = ''
  try {
    while (true) {
      const chunk = await reader.read()
      if (chunk.done) break
      bytes += chunk.value.byteLength
      if (bytes > 32 * 1024) {
        await reader.cancel()
        return 'nicht_lesbar'
      }
      text += decoder.decode(chunk.value, { stream: true })
    }
    const body: unknown = JSON.parse(text + decoder.decode())
    if (body && typeof body === 'object' && 'error' in body && body.error && typeof body.error === 'object') {
      const error = body.error
      const reported = 'code' in error && typeof error.code === 'string' ? error.code
        : 'type' in error && typeof error.type === 'string' ? error.type : ''
      if (allowed.includes(reported)) return reported
    }
    return 'unbekannt'
  } catch {
    return 'nicht_lesbar'
  } finally {
    reader.releaseLock()
  }
}

export function foodContext(dishes: Dish[], recent: string[]) {
  const bestCount = Math.min(10, Math.ceil(dishes.length / 2))
  const examples = dishes.slice(0, 20).map(({ name, average_rating, rating_count }) => ({ name, average_rating, rating_count }))
  return {
    positive_examples: examples.slice(0, bestCount),
    negative_examples: examples.slice(bestCount),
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
