import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { currentLanguage, i18n, loadNamespace } from './index'
import type { LazyNamespace } from './resources'

/*
 * Namespaces that are not bundled (OPS-05, OPS-07): long texts that only some pages need, such as
 * "Kebijakan privasi". They are listed in `lazyNamespaces` (resources.ts) with a loader per language
 * (loaders.ts); `loadNamespace` (index.ts) adds the current language's file, and a language switch
 * loads the other one first. The service worker precaches every built chunk, so they work offline.
 * Routes can call `loadNamespace` in their loader; components can use the hook below.
 */

export { type LazyNamespace, lazyNamespaces } from './resources'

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
    loadNamespace(namespace).then(
      () => active && setResult({ key, state: 'ready' }),
      () => active && setResult({ key, state: 'failed' }),
    )
    return () => {
      active = false
    }
  }, [namespace, key])

  const state: LazyNamespaceState = i18n.hasResourceBundle(language, namespace)
    ? 'ready'
    : result?.key === key
      ? result.state
      : 'loading'
  return { state, retry: () => setAttempt((count) => count + 1) }
}
