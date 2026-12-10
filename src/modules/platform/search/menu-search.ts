import type { LinkProps } from '@tanstack/react-router'
import type { LucideIcon } from 'lucide-react'
import { normalizeWords } from '@/modules/help/help-search'

/*
 * The "Menu" group of the global search (PLT-05): the places the person can open, each with its
 * label in the current language and keywords (its label in the other language, synonyms in both
 * languages, and the name of its sidebar group). Every query word must prefix-match a word of the
 * entry. A word found in the label scores 2 and one found in the keywords scores 1, so label matches
 * rank first; ties keep the menu order.
 */

/** Where a result goes, ready for `<Link {...target}>`. */
export interface SearchTarget {
  to: LinkProps['to']
  params?: LinkProps['params']
  search?: LinkProps['search']
}

export interface MenuEntry {
  /** Unique within the list, for React keys and option ids. */
  key: string
  label: string
  /** The sidebar group or area it belongs to ("Pengaturan perusahaan", "Akun saya"), if any. */
  context?: string
  icon: LucideIcon
  target: SearchTarget
  /** Free text: the other language's label, synonyms in both languages, the context. */
  keywords: string
}

interface IndexedEntry {
  entry: MenuEntry
  label: readonly string[]
  keywords: readonly string[]
}

export type MenuIndex = readonly IndexedEntry[]

export function buildMenuIndex(entries: readonly MenuEntry[]): MenuIndex {
  return entries.map((entry) => ({
    entry,
    label: normalizeWords(entry.label),
    keywords: normalizeWords(entry.keywords),
  }))
}

/** The entries matching the query, best first, at most `limit`. An empty query matches nothing. */
export function searchMenu(index: MenuIndex, query: string, limit = 5): MenuEntry[] {
  const queryWords = normalizeWords(query)
  if (queryWords.length === 0) return []
  const scored: { entry: MenuEntry; score: number; order: number }[] = []
  index.forEach((item, order) => {
    let score = 0
    for (const queryWord of queryWords) {
      const matches = (word: string) => word.startsWith(queryWord)
      const wordScore = item.label.some(matches) ? 2 : item.keywords.some(matches) ? 1 : 0
      if (wordScore === 0) return
      score += wordScore
    }
    scored.push({ entry: item.entry, score, order })
  })
  return scored
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, limit)
    .map((item) => item.entry)
}
