import { XMLParser, XMLValidator } from 'fast-xml-parser'

export const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000
export const MAX_CANDIDATES = 20
export const TOPICS = ['Dortmund', 'Deutschland', 'Welt', 'Wissenschaft', 'Umwelt', 'Gesellschaft', 'Technologie', 'Kultur', 'Sport'] as const
export type Topic = typeof TOPICS[number]

export type Source = {
  name: 'Europäische Kommission' | 'Horizon Magazine'
  feedUrl: string
  articleHost: string
  defaultAuthor?: string
}

export const SOURCES: readonly Source[] = [
  {
    name: 'Europäische Kommission',
    feedUrl: 'https://commission.europa.eu/node/2/rss_de',
    articleHost: 'commission.europa.eu',
    defaultAuthor: 'Europäische Kommission'
  },
  {
    name: 'Horizon Magazine',
    feedUrl: 'https://projects.research-and-innovation.ec.europa.eu/en/horizon-magazine/articles.xml',
    articleHost: 'projects.research-and-innovation.ec.europa.eu'
  }
]

export type Candidate = {
  original_url: string
  original_title: string
  source: Source['name']
  author: string
  published_at: string
  excerpt: string
}

export type StoredArticle = {
  id: string
  original_url: string
  original_title: string
  processed_at: string | null
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

function decodeEntities(value: string): string {
  const named: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
  return value.replace(/&(#x[0-9a-f]+|#[0-9]+|amp|lt|gt|quot|apos|nbsp);/gi, (whole, entity: string) => {
    if (!entity.startsWith('#')) return named[entity.toLowerCase()] ?? whole
    const number = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10)
    return number > 0 && number <= 0x10ffff && !(number >= 0xd800 && number <= 0xdfff)
      ? String.fromCodePoint(number) : ''
  })
}

function cleanText(value: unknown, limit: number): string {
  if (typeof value !== 'string') return ''
  return decodeEntities(decodeEntities(value))
    .replace(/<[^>]*>/g, ' ')
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')
    .replace(/\s+/g, ' ').trim().slice(0, limit).trim()
}

export function canonicalUrl(value: unknown, source: Source): string | null {
  if (typeof value !== 'string' || value.length > 2000) return null
  try {
    const url = new URL(decodeEntities(value.trim()))
    if (url.protocol !== 'https:' || url.hostname !== source.articleHost || url.port || url.username || url.password) return null
    url.hash = ''
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_.+|fbclid|gclid)$/i.test(key)) url.searchParams.delete(key)
    }
    return url.toString()
  } catch {
    return null
  }
}

export function titleKey(title: string): string {
  return title.normalize('NFKC').toLocaleLowerCase('de-DE').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

export function parseFeed(xml: string, source: Source, now = Date.now()): Candidate[] {
  if (/<!\s*(doctype|entity)\b/i.test(xml) || XMLValidator.validate(xml) !== true) throw new Error('Ungültiger RSS-Feed')
  const parsed: unknown = new XMLParser({
    ignoreAttributes: true, parseTagValue: false, processEntities: false, maxNestedTags: 40
  }).parse(xml)
  if (!isRecord(parsed) || !isRecord(parsed.rss) || !isRecord(parsed.rss.channel)) throw new Error('Unbekanntes RSS-Format')
  const item = parsed.rss.channel.item
  const items = (Array.isArray(item) ? item : item ? [item] : []).slice(0, 60)
  const candidates: Candidate[] = []
  for (const entry of items) {
    if (!isRecord(entry)) continue
    const original_url = canonicalUrl(entry.link, source)
    const original_title = cleanText(entry.title, 250)
    const author = cleanText(entry['dc:creator'] ?? entry.author ?? source.defaultAuthor, 150)
    const excerpt = cleanText(entry.description, 450)
    const date = typeof entry.pubDate === 'string' ? Date.parse(entry.pubDate) : NaN
    if (!original_url || !original_title || !author || !excerpt || !Number.isFinite(date) || date < now - MAX_AGE_MS || date > now + 5 * 60 * 1000) continue
    candidates.push({
      original_url, original_title, source: source.name, author,
      published_at: new Date(date).toISOString(), excerpt
    })
  }
  return candidates
}

export function newCandidates(candidates: Candidate[], stored: StoredArticle[]): Candidate[] {
  const byUrl = new Map(stored.map(article => [article.original_url, article]))
  const usedTitles = new Set(stored.filter(article => article.processed_at).map(article => titleKey(article.original_title)))
  const seenUrls = new Set<string>()
  return [...candidates].sort((a, b) => b.published_at.localeCompare(a.published_at)).filter(candidate => {
    const key = titleKey(candidate.original_title)
    if (!key || seenUrls.has(candidate.original_url) || usedTitles.has(key) || byUrl.get(candidate.original_url)?.processed_at) return false
    seenUrls.add(candidate.original_url)
    usedTitles.add(key)
    return true
  }).slice(0, MAX_CANDIDATES)
}

export type Selection = { decision: 'keep' | 'select'; candidate_id: number; headline: string; summary: string; topic: Topic }

export function validSelection(value: unknown, count: number): Selection | null {
  if (!isRecord(value) || (value.decision !== 'keep' && value.decision !== 'select')
    || !Number.isInteger(value.candidate_id) || typeof value.candidate_id !== 'number'
    || typeof value.headline !== 'string' || typeof value.summary !== 'string'
    || typeof value.topic !== 'string') return null
  const topic = TOPICS.find(item => item === value.topic)
  if (!topic) return null
  const headline = value.headline.trim()
  const summary = value.summary.trim()
  if (value.decision === 'keep') {
    return value.candidate_id === -1 && !headline && !summary
      ? { decision: 'keep', candidate_id: -1, headline, summary, topic } : null
  }
  if (value.candidate_id < 0 || value.candidate_id >= count || !headline || headline.length > 250
    || !summary || summary.length > 500 || summary.split(/\s+/).length > 35
    || /https?:\/\/|[<>]|[\u0000-\u001f\u007f]/i.test(`${headline} ${summary}`)) return null
  return { decision: 'select', candidate_id: value.candidate_id, headline, summary, topic }
}
