import type { HelpArticle, HelpBlock, HelpKey, HelpStep, UiHintKey } from './content/types'

/*
 * Bantuan's search (OPS-06), written in-house: an index per language of each article's title,
 * keywords, summary and body (steps, paragraphs, tips, notes and the labels of UI hints). Every
 * query word must prefix-match a word of the article; matches score 8 in the title, 4 in the
 * keywords, 2 in the summary and 1 in the body. Ties keep the topic order, and at most 20 show.
 */

export const MIN_QUERY_LENGTH = 2
export const MAX_RESULTS = 20

const weights = { title: 8, keywords: 4, summary: 2, body: 1 } as const
type Field = keyof typeof weights

/** Translates a help key (`articles.…`) or a UI hint key (`attendance:…`). */
export type HelpTranslate = (key: HelpKey | UiHintKey) => string

interface IndexedArticle {
  article: HelpArticle
  words: Record<Field, readonly string[]>
}

export type HelpIndex = readonly IndexedArticle[]

/** Lower case, accents removed (NFD), split on anything that is not a letter or a digit. */
export function normalizeWords(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
}

function stepTexts(step: HelpStep, translate: HelpTranslate): string[] {
  return [translate(step.text), ...(step.hints ?? []).map((hint) => translate(hint.label))]
}

function blockTexts(block: HelpBlock, translate: HelpTranslate): string[] {
  switch (block.kind) {
    case 'paragraph':
    case 'tip':
    case 'note':
      return [translate(block.text)]
    case 'steps':
      return block.items.flatMap((step) => stepTexts(step, translate))
    case 'platforms':
      return block.tabs.flatMap((tab) => tab.steps.flatMap((step) => stepTexts(step, translate)))
    case 'link':
      return [translate(block.label)]
  }
}

export function buildHelpIndex(
  articles: readonly HelpArticle[],
  translate: HelpTranslate,
): HelpIndex {
  return articles.map((article) => {
    const key = (field: 'title' | 'summary' | 'keywords') =>
      translate(`articles.${article.id}.${field}` as HelpKey)
    return {
      article,
      words: {
        title: normalizeWords(key('title')),
        keywords: normalizeWords(key('keywords')),
        summary: normalizeWords(key('summary')),
        body: normalizeWords(
          article.blocks.flatMap((block) => blockTexts(block, translate)).join(' '),
        ),
      },
    }
  })
}

/** The best weight of a query word in an article, or 0 when no word of the article starts with it. */
function scoreWord(entry: IndexedArticle, queryWord: string): number {
  for (const field of Object.keys(weights) as Field[]) {
    if (entry.words[field].some((word) => word.startsWith(queryWord))) return weights[field]
  }
  return 0
}

/** Articles matching the query, best first. Fewer than 2 characters search nothing. */
export function searchHelp(index: HelpIndex, query: string): HelpArticle[] {
  if (query.trim().length < MIN_QUERY_LENGTH) return []
  const queryWords = normalizeWords(query)
  if (queryWords.length === 0) return []
  const scored: { article: HelpArticle; score: number; order: number }[] = []
  index.forEach((entry, order) => {
    let score = 0
    for (const queryWord of queryWords) {
      const wordScore = scoreWord(entry, queryWord)
      if (wordScore === 0) return
      score += wordScore
    }
    scored.push({ article: entry.article, score, order })
  })
  return scored
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, MAX_RESULTS)
    .map((entry) => entry.article)
}
