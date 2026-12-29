import { useEffect, useRef, useState } from 'react'
import { supabase } from './supabaseClient'
import { visibleGoodNews, type GoodNewsArticle } from './goodNews'

export function GoodNewsCard({ userId, refreshToken, online }: { userId: string | null; refreshToken: number; online: boolean }) {
  const [article, setArticle] = useState<GoodNewsArticle | null>(null)
  const [articleOwner, setArticleOwner] = useState<string | null>(null)
  const [cached, setCached] = useState(false)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [now, setNow] = useState(Date.now())
  const [pollToken, setPollToken] = useState(0)
  const version = useRef(0)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000)
    const poll = window.setInterval(() => setPollToken(value => value + 1), 15 * 60000)
    const onVisible = () => { if (document.visibilityState === 'visible') setPollToken(value => value + 1) }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      window.clearInterval(poll)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  useEffect(() => {
    if (!supabase || !userId) return
    const client = supabase
    const currentVersion = ++version.current
    void (async () => {
      try {
        const [news, dismissals] = await Promise.all([
          client.from('good_news_articles').select('id,original_url,source,author,headline,summary,topic,published_at,selected_at').eq('is_current', true).maybeSingle(),
          client.from('good_news_dismissals').select('article_id').eq('user_id', userId)
        ])
        if (news.error || dismissals.error) throw new Error('Daten nicht verfügbar')
        if (version.current !== currentVersion) return
        setArticle(visibleGoodNews(news.data, new Set((dismissals.data ?? []).map(item => item.article_id))))
        setArticleOwner(userId)
        setCached(false)
        setNotice('')
      } catch {
        if (version.current !== currentVersion) return
        console.warn('Good News: Aktualisierung fehlgeschlagen')
        setCached(true)
      }
    })()
    return () => { version.current++ }
  }, [userId, refreshToken, pollToken])

  const dismiss = async () => {
    if (!supabase || !article || !userId || articleOwner !== userId || saving) return
    setSaving(true)
    setNotice('')
    const { error } = await supabase.from('good_news_dismissals').insert({ article_id: article.id, user_id: userId })
    setSaving(false)
    if (error && error.code !== '23505') {
      console.warn('Good News: Ausblenden fehlgeschlagen', error.code)
      setNotice('Ausblenden nicht möglich. Bitte versuche es erneut.')
      return
    }
    version.current++
    setArticle(null)
  }

  const visible = articleOwner === userId ? visibleGoodNews(article, new Set(), now) : null
  if (!visible) return null
  const old = now - Date.parse(visible.published_at) > 48 * 60 * 60 * 1000
  const published = new Intl.DateTimeFormat('de-DE', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Berlin'
  }).format(new Date(visible.published_at))

  return <section className="good-news" aria-labelledby="good-news-heading">
    <div className="good-news-top"><p id="good-news-heading">☀️ 4P Good News</p><span>{visible.topic}</span></div>
    <h2>{visible.headline}</h2>
    <p className="good-news-summary">{visible.summary}</p>
    <p className="good-news-source">{visible.source}{visible.author !== visible.source && ` · ${visible.author}`} · {published} Uhr</p>
    <p className="good-news-credit">KI-Zusammenfassung und ggf. Übersetzung · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a></p>
    {visible.source === 'Horizon Magazine' && <p className="good-news-credit" lang="en">This article was originally published in Horizon, the EU Research and Innovation magazine.</p>}
    {(cached || !online || old) && <p className="good-news-stale">{cached || !online ? 'Zuletzt geladene Nachricht' : 'Bereits vor einiger Zeit veröffentlicht'}</p>}
    {notice && <p className="good-news-notice" role="status">{notice}</p>}
    <div className="good-news-actions">
      <a className="primary-button" href={visible.original_url} target="_blank" rel="noopener noreferrer">Artikel lesen ↗</a>
      <button className="secondary-button" type="button" disabled={saving} onClick={() => void dismiss()}>{saving ? 'Wird ausgeblendet…' : 'Ausblenden'}</button>
    </div>
  </section>
}
