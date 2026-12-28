import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { OccasionCard } from './OccasionCard'
import type { Occasion } from './occasions'

const christmas: Occasion = { key: 'annual:christmas', label: 'Weihnachten', date: '2026-12-24', kind: 'occasion', leadDays: 3 }

describe('Terminkarte', () => {
  it('hebt den heutigen Anlass hervor und hält die Animation aus dem Screenreader fern', () => {
    const markup = renderToStaticMarkup(createElement(OccasionCard, {
      event: christmas, today: '2026-12-24', name: 'Alex', saving: false, onDismiss: vi.fn(),
    }))
    expect(markup).toContain('Heute ist Weihnachten!')
    expect(markup).toContain('occasion-notice-today')
    expect(markup).toContain('celebration-christmas')
    expect(markup).toContain('aria-hidden="true"')
    expect(markup).toContain('aria-label="Weihnachten: Terminhinweis ausblenden"')
  })

  it('zeigt einen zukünftigen Anlass ohne heutige Hervorhebung oder Animation', () => {
    const markup = renderToStaticMarkup(createElement(OccasionCard, {
      event: christmas, today: '2026-12-22', name: 'Alex', saving: false, onDismiss: vi.fn(),
    }))
    expect(markup).toContain('noch 2 Tage bis Weihnachten')
    expect(markup).not.toContain('occasion-notice-today')
    expect(markup).not.toContain('occasion-celebration')
  })
})
