import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { helpArticles } from './content'
import type { HelpKey, UiHintKey } from './content/types'
import { buildHelpIndex, type HelpIndex } from './help-search'

function isUiHintKey(key: HelpKey | UiHintKey): key is UiHintKey {
  return key.includes(':')
}

/**
 * The search index in the current language, built once per language. `enabled` false builds
 * nothing: the global search (PLT-05) passes it until the lazy `help` namespace has loaded, so the
 * index is never built from untranslated keys.
 */
export function useHelpIndex(enabled = true): HelpIndex {
  const { t, i18n } = useTranslation('help')
  const { t: tAny } = useTranslation()
  const language = i18n.resolvedLanguage
  // biome-ignore lint/correctness/useExhaustiveDependencies: rebuilt when the language changes
  return useMemo(
    () =>
      enabled
        ? buildHelpIndex(helpArticles, (key) =>
            // UI hint keys belong to other namespaces, checked by the content test; typed keys
            // cannot express "a key of any core namespace", hence the cast.
            isUiHintKey(key) ? tAny(key as never) : t(key),
          )
        : [],
    [language, t, tAny, enabled],
  )
}
