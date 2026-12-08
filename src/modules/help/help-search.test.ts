import { describe, expect, it } from 'vitest'
import { i18n } from '@/i18n'
import { helpArticles } from './content'
import type { HelpKey, UiHintKey } from './content/types'
import { buildHelpIndex, MAX_RESULTS, normalizeWords, searchHelp } from './help-search'

/** The real index in a language, as Bantuan builds it. */
function indexIn(lng: 'id' | 'en') {
  const t = i18n.getFixedT(lng)
  return buildHelpIndex(helpArticles, (key: HelpKey | UiHintKey) =>
    // Test helper: every key exists (checked by the content test).
    t((key.includes(':') ? key : `help:${key}`) as never),
  )
}

/** An index over the real articles with made-up texts, to check the ranking precisely. */
function fakeIndex(texts: Record<string, string>) {
  return buildHelpIndex(helpArticles, (key) => texts[key] ?? '')
}

describe('normalizeWords', () => {
  it('lowers the case, removes accents and splits on punctuation', () => {
    expect(normalizeWords('Café, Kopi-Susu! ÉCLAIR')).toEqual(['cafe', 'kopi', 'susu', 'eclair'])
  })
})

describe('searchHelp', () => {
  it('needs at least 2 characters', () => {
    const index = indexIn('id')
    expect(searchHelp(index, 'a')).toEqual([])
    expect(searchHelp(index, ' a ')).toEqual([])
    // "ab" is a prefix of "absen".
    expect(searchHelp(index, 'ab').length).toBeGreaterThan(0)
  })

  it('matches word prefixes, ignoring case and accents', () => {
    const index = fakeIndex({ 'articles.offline.title': 'Saat tidak ada koneksi' })
    expect(searchHelp(index, 'KONEK').map((article) => article.id)).toEqual(['offline'])
    expect(searchHelp(index, 'kónék').map((article) => article.id)).toEqual(['offline'])
    // Not a prefix of any word.
    expect(searchHelp(index, 'nek')).toEqual([])
  })

  it('needs every query word to match', () => {
    const index = fakeIndex({
      'articles.offline.title': 'Saat tidak ada koneksi',
      'articles.password.title': 'Kata sandi koneksi',
    })
    expect(searchHelp(index, 'koneksi sandi').map((article) => article.id)).toEqual(['password'])
  })

  it('ranks title over keywords over summary over body, and keeps the topic order on ties', () => {
    const index = fakeIndex({
      'articles.sessions.body.intro': 'lembur',
      'articles.password.summary': 'lembur',
      'articles.offline.keywords': 'lembur',
      'articles.leave-balance.title': 'Lembur',
      'articles.leave-request.title': 'Lembur',
    })
    expect(searchHelp(index, 'lembur').map((article) => article.id)).toEqual([
      'leave-request',
      'leave-balance',
      'offline',
      'password',
      'sessions',
    ])
  })

  it('shows at most 20 results', () => {
    const texts = Object.fromEntries(
      helpArticles.map((article) => [`articles.${article.id}.title`, 'sama']),
    )
    expect(searchHelp(fakeIndex(texts), 'sama')).toHaveLength(MAX_RESULTS)
  })

  it('finds the clock-in guide in both languages', () => {
    expect(searchHelp(indexIn('id'), 'absen masuk')[0]?.id).toBe('clock-in-out')
    expect(searchHelp(indexIn('en'), 'clock in')[0]?.id).toBe('clock-in-out')
  })

  it('finds the hint labels too', () => {
    // "Absen Masuk" is the clock button's real label, shown as a hint in the guide.
    const ids = searchHelp(indexIn('id'), 'absen').map((article) => article.id)
    expect(ids).toContain('clock-in-out')
  })
})
