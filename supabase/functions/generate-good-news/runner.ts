import { MAX_AGE_MS, newCandidates, parseFeed, SOURCES, validSelection, type Candidate, type Selection, type Source, type StoredArticle } from './helpers.ts'

export type CurrentArticle = {
  headline: string
  summary: string
  topic: string
  published_at: string
}

export type NewsContext = {
  articles: (StoredArticle & { selected_at: string | null })[]
  current: CurrentArticle | null
}

export type NewsDependencies = {
  readFeed: (source: Source) => Promise<string>
  loadContext: () => Promise<NewsContext>
  saveCandidates: (candidates: Candidate[]) => Promise<StoredArticle[]>
  select: (candidates: Candidate[], current: CurrentArticle | null, previousTitles: string[]) => Promise<unknown>
  finish: (status: 'completed' | 'no_candidates' | 'failed', ids?: string[], selectedId?: string | null, result?: Selection) => Promise<void>
  warn: (message: string) => void
}

export async function runGoodNews(deps: NewsDependencies, now = Date.now()): Promise<void> {
  try {
    const feeds = await Promise.allSettled(SOURCES.map(async source => parseFeed(await deps.readFeed(source), source, now)))
    const failed = feeds.filter(feed => feed.status === 'rejected').length
    if (failed) deps.warn(`${failed} RSS-Quelle(n) nicht verfügbar oder ungültig`)
    if (failed === SOURCES.length) throw new Error('Keine RSS-Quelle verfügbar')
    const fetched = feeds.flatMap(feed => feed.status === 'fulfilled' ? feed.value : [])
    const context = await deps.loadContext()
    const candidates = newCandidates(fetched, context.articles)
    if (!candidates.length) {
      await deps.finish('no_candidates')
      return
    }

    const saved = await deps.saveCandidates(candidates)
    const pending = new Map(saved.filter(article => !article.processed_at).map(article => [article.original_url, article]))
    const eligible = candidates.filter(candidate => pending.get(candidate.original_url)?.original_title === candidate.original_title)
    if (!eligible.length) {
      await deps.finish('no_candidates')
      return
    }
    const previousTitles = context.articles.filter(article => article.selected_at).slice(0, 20).map(article => article.original_title)
    const current = context.current && now - Date.parse(context.current.published_at) <= MAX_AGE_MS ? context.current : null
    const selection = validSelection(await deps.select(eligible, current, previousTitles), eligible.length)
    if (!selection) throw new Error('Ungültige KI-Auswahl')
    const ids = eligible.map(candidate => {
      const article = pending.get(candidate.original_url)
      if (!article) throw new Error('Kandidat nicht gespeichert')
      return article.id
    })
    const selectedId = selection.decision === 'select' ? ids[selection.candidate_id] : null
    await deps.finish('completed', ids, selectedId, selection)
  } catch (error) {
    try {
      await deps.finish('failed')
    } catch {
      deps.warn('Fehlerstatus konnte nicht gespeichert werden')
    }
    throw error
  }
}
