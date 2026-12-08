import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { currentLanguage, i18n, type Language } from './index'
import type privacy from './locales/id/privacy.json'

/*
 * Namespaces that are not in the bundled `resources` (OPS-05, OPS-07): long texts that only one
 * page needs, such as "Kebijakan privasi". The active language's file is imported with the page (a
 * dynamic `import()`, its own small chunk) and added with `addResourceBundle`; switching the
 * language loads the other file. The service worker precaches every built chunk, so they work
 * offline too. Add a namespace here, to `LazyResources`, and to `locales/<lang>/`.
 */

type Loader = () => Promise<{ default: Record<string, unknown> }>

const loaders = {
  privacy: {
    id: () => import('./locales/id/privacy.json'),
    en: () => import('./locales/en/privacy.json'),
  },
} as const satisfies Record<string, Record<Language, Loader>>

/** The lazy namespaces' types, for typed keys (`src/i18n/i18next.d.ts`). Types only: no bundling. */
export interface LazyResources {
  privacy: typeof privacy
}

export type LazyNamespace = keyof typeof loaders

export const lazyNamespaces = Object.keys(loaders) as LazyNamespace[]

/** Loads a lazy namespace for a language (once; later calls resolve at once). */
export async function loadNamespace(namespace: LazyNamespace, language: Language): Promise<void> {
  if (i18n.hasResourceBundle(language, namespace)) return
  const { default: bundle } = await loaders[namespace][language]()
  i18n.addResourceBundle(language, namespace, bundle, true, true)
}

export type LazyNamespaceState = 'loading' | 'ready' | 'failed'

/**
 * Loads a lazy namespace for the current language, and again when the language changes. Render
 * the translated content only once it is `ready`; `retry` loads again after `failed` (offline
 * before the chunk was cached, or a chunk missing after a deploy).
 */
export function useLazyNamespace(namespace: LazyNamespace): {
  state: LazyNamespaceState
  retry: () => void
} {
  // Re-renders on language changes, so the effect below follows the language.
  useTranslation()
  const language = currentLanguage()
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ key: string; state: LazyNamespaceState }>()
  const key = `${language}:${attempt}`

  useEffect(() => {
    let active = true
    loadNamespace(namespace, language).then(
      () => active && setResult({ key, state: 'ready' }),
      () => active && setResult({ key, state: 'failed' }),
    )
    return () => {
      active = false
    }
  }, [namespace, language, key])

  const state: LazyNamespaceState = i18n.hasResourceBundle(language, namespace)
    ? 'ready'
    : result?.key === key
      ? result.state
      : 'loading'
  return { state, retry: () => setAttempt((count) => count + 1) }
}
