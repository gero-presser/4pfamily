import { describe, expect, it, vi } from 'vitest'
import { visibleGoodNews } from './goodNews'
import { canonicalUrl, newCandidates, parseFeed, SOURCES, validSelection, type Candidate } from '../supabase/functions/generate-good-news/helpers'
import { runGoodNews, type NewsDependencies } from '../supabase/functions/generate-good-news/runner'

const now = Date.parse('2026-06-01T10:00:00Z')
const source = SOURCES[0]
const url = 'https://commission.europa.eu/news/example'
const xml = `<rss><channel><item><title>Eine gute Nachricht</title><link>${url}?utm_source=test</link><description><![CDATA[Ein kurzer Bericht.]]></description><pubDate>Mon, 01 Jun 2026 09:00:00 GMT</pubDate></item></channel></rss>`

function candidate(overrides: Partial<Candidate> = {}): Candidate {
  return { original_url: url, original_title: 'Eine gute Nachricht', source: source.name, author: 'Europäische Kommission', published_at: '2026-06-01T09:00:00.000Z', excerpt: 'Ein kurzer Bericht.', ...overrides }
}

describe('Good-News-Quellen und Auswahl', () => {
  it('übernimmt nur echte, aktuelle Feedmetadaten und entfernt Tracking', () => {
    expect(parseFeed(xml, source, now)).toEqual([candidate()])
    expect(parseFeed(xml.replace('01 Jun', '01 May'), source, now)).toEqual([])
    expect(parseFeed(xml.replace(url, 'https://example.com/news'), source, now)).toEqual([])
    expect(parseFeed(xml.replace('Ein kurzer Bericht.', ''), source, now)).toEqual([])
    expect(canonicalUrl('https://commission.europa.eu.evil.example/news', source)).toBeNull()
    expect(canonicalUrl('https://attacker@commission.europa.eu/news', source)).toBeNull()
    expect(canonicalUrl('http://commission.europa.eu/news', source)).toBeNull()
  })

  it('weist DTD und externe Entitäten zurück', () => {
    expect(() => parseFeed(`<!DOCTYPE rss [<!ENTITY x SYSTEM "file:///test">]>${xml}`, source, now)).toThrow()
    expect(() => parseFeed('<rss><broken></rss>', source, now)).toThrow()
  })

  it('schließt verarbeitete URLs und gleiche normalisierte Überschriften aus', () => {
    const stored = [{ id: '1', original_url: url, original_title: 'Eine gute Nachricht!', processed_at: '2026-06-01' }]
    expect(newCandidates([candidate(), candidate({ original_url: `${url}-2`, original_title: 'Eine gute Nachricht' })], stored)).toEqual([])
    expect(newCandidates([candidate(), candidate({ original_url: `${url}-2` })], [])).toHaveLength(1)
  })

  it('akzeptiert ausschließlich Kandidaten-IDs und kurze, sichere Antworten', () => {
    const good = { decision: 'select', candidate_id: 0, headline: 'Gute Nachricht', summary: 'Ein Fortschritt.', topic: 'Wissenschaft' }
    expect(validSelection(good, 1)).toEqual(good)
    expect(validSelection({ ...good, candidate_id: 1 }, 1)).toBeNull()
    expect(validSelection({ ...good, summary: Array(36).fill('Wort').join(' ') }, 1)).toBeNull()
    expect(validSelection({ ...good, summary: 'Lies https://example.com' }, 1)).toBeNull()
    expect(validSelection({ ...good, topic: 'Erfunden' }, 1)).toBeNull()
    expect(validSelection({ ...good, decision: 'keep', candidate_id: -1 }, 1)).toBeNull()
  })
})

describe('Good-News-Lauf', () => {
  function dependencies(): NewsDependencies {
    return {
      readFeed: vi.fn(async source => source === SOURCES[0] ? xml : '<rss><channel/></rss>'),
      loadContext: vi.fn(async () => ({ articles: [], current: null })),
      saveCandidates: vi.fn(async (candidates: Candidate[]) => candidates.map(item => ({ id: 'test-id', original_url: item.original_url, original_title: item.original_title, processed_at: null }))),
      select: vi.fn(async () => ({ decision: 'select', candidate_id: 0, headline: 'Gute Nachricht', summary: 'Ein Fortschritt.', topic: 'Wissenschaft' })),
      finish: vi.fn(async () => {}),
      warn: vi.fn()
    }
  }

  it('führt bei neuen Kandidaten genau eine Auswahl aus und speichert nur deren ID', async () => {
    const deps = dependencies()
    await runGoodNews(deps, now)
    expect(deps.select).toHaveBeenCalledTimes(1)
    expect(deps.finish).toHaveBeenCalledWith('completed', ['test-id'], 'test-id', expect.objectContaining({ decision: 'select' }))
  })

  it('ruft die KI ohne neue Kandidaten nicht auf', async () => {
    const deps = dependencies()
    deps.loadContext = vi.fn(async () => ({ articles: [{ id: 'test-id', original_url: url, original_title: 'Eine gute Nachricht', processed_at: '2026-06-01', selected_at: null }], current: null }))
    await runGoodNews(deps, now)
    expect(deps.select).not.toHaveBeenCalled()
    expect(deps.finish).toHaveBeenCalledWith('no_candidates')
  })

  it('behält bei ungeeigneter Auswahl die aktuelle Nachricht und verarbeitet Kandidaten', async () => {
    const deps = dependencies()
    deps.select = vi.fn(async () => ({ decision: 'keep', candidate_id: -1, headline: '', summary: '', topic: 'Welt' }))
    await runGoodNews(deps, now)
    expect(deps.finish).toHaveBeenCalledWith('completed', ['test-id'], null, expect.objectContaining({ decision: 'keep' }))
  })

  it('meldet Fehler und veröffentlicht keine ungültige KI-Auswahl', async () => {
    const deps = dependencies()
    deps.select = vi.fn(async () => ({ decision: 'select', candidate_id: 99, headline: 'Falsch', summary: 'Falsch', topic: 'Welt' }))
    await expect(runGoodNews(deps, now)).rejects.toThrow('Ungültige KI-Auswahl')
    expect(deps.finish).toHaveBeenCalledWith('failed')
    expect(deps.finish).not.toHaveBeenCalledWith('completed', expect.anything(), expect.anything(), expect.anything())
  })

  it('funktioniert bei Ausfall einer Quelle und meldet den Ausfall beider Quellen', async () => {
    const partial = dependencies()
    partial.readFeed = vi.fn(async source => { if (source === SOURCES[1]) throw new Error('offline'); return xml })
    await runGoodNews(partial, now)
    expect(partial.select).toHaveBeenCalledTimes(1)
    expect(partial.warn).toHaveBeenCalled()
    const failed = dependencies()
    failed.readFeed = vi.fn(async () => { throw new Error('offline') })
    await expect(runGoodNews(failed, now)).rejects.toThrow('Keine RSS-Quelle verfügbar')
    expect(failed.select).not.toHaveBeenCalled()
    expect(failed.finish).toHaveBeenCalledWith('failed')
  })
})

describe('Persönliche Good-News-Anzeige', () => {
  const article = { id: 'first', original_url: url, source: source.name, author: 'Europäische Kommission', headline: 'Gute Nachricht', summary: 'Ein Fortschritt.', topic: 'Wissenschaft', published_at: '2026-06-01T09:00:00Z', selected_at: '2026-06-01T09:30:00Z' }
  it('blendet nur die gemerkte Nachricht aus und zeigt eine neue wieder an', () => {
    expect(visibleGoodNews(article, new Set(), now)).toEqual(article)
    expect(visibleGoodNews(article, new Set(['first']), now)).toBeNull()
    expect(visibleGoodNews({ ...article, id: 'second' }, new Set(['first']), now)?.id).toBe('second')
  })
  it('zeigt keine abgelaufenen oder unsicheren Original-Links', () => {
    expect(visibleGoodNews(article, new Set(), now + 169 * 60 * 60 * 1000)).toBeNull()
    expect(visibleGoodNews({ ...article, original_url: 'https://example.com/' }, new Set(), now)).toBeNull()
    expect(visibleGoodNews({ ...article, original_url: 'javascript:alert(1)' }, new Set(), now)).toBeNull()
  })
})
