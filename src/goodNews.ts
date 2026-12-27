export type GoodNewsArticle = {
  id: string
  original_url: string
  source: 'Europäische Kommission' | 'Horizon Magazine'
  author: string
  headline: string
  summary: string
  topic: string
  published_at: string
  selected_at: string
}

export function visibleGoodNews(value: unknown, dismissed: ReadonlySet<string>, now = Date.now()): GoodNewsArticle | null {
  if (!value || typeof value !== 'object') return null
  const article = value as Record<string, unknown>
  if (typeof article.id !== 'string' || dismissed.has(article.id)
    || typeof article.original_url !== 'string' || typeof article.source !== 'string'
    || typeof article.author !== 'string' || !article.author.trim()
    || typeof article.headline !== 'string' || !article.headline.trim() || article.headline.length > 250
    || typeof article.summary !== 'string' || !article.summary.trim() || article.summary.trim().split(/\s+/).length > 35
    || typeof article.topic !== 'string' || typeof article.published_at !== 'string'
    || typeof article.selected_at !== 'string') return null
  const published = Date.parse(article.published_at)
  if (!Number.isFinite(published) || published < now - 7 * 24 * 60 * 60 * 1000 || published > now + 5 * 60 * 1000) return null
  try {
    const url = new URL(article.original_url)
    const expectedHost = article.source === 'Europäische Kommission' ? 'commission.europa.eu'
      : article.source === 'Horizon Magazine' ? 'projects.research-and-innovation.ec.europa.eu' : ''
    if (url.protocol !== 'https:' || !expectedHost || url.hostname !== expectedHost || url.port || url.username || url.password) return null
  } catch {
    return null
  }
  return article as GoodNewsArticle
}
