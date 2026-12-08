import type { Language } from './languages'
import type { CoreNamespace, LazyNamespace } from './resources'

type Strings = object
type JsonModule = { default: Strings }

/**
 * The core namespaces of each language that is not bundled (OPS-07). `id` is in the entry
 * (resources.ts), so it has no loader.
 */
export const coreLoaders: Record<
  Exclude<Language, 'id'>,
  () => Promise<Record<CoreNamespace, Strings>>
> = {
  en: () => import('./core-en').then((module) => module.coreEn),
}

/** The lazy namespaces, per language: each file is its own small chunk. */
export const lazyLoaders: Record<LazyNamespace, Record<Language, () => Promise<JsonModule>>> = {
  brand: {
    id: () => import('./locales/id/brand.json'),
    en: () => import('./locales/en/brand.json'),
  },
  dev: {
    id: () => import('./locales/id/dev.json'),
    en: () => import('./locales/en/dev.json'),
  },
  help: {
    id: () => import('./locales/id/help.json'),
    en: () => import('./locales/en/help.json'),
  },
  privacy: {
    id: () => import('./locales/id/privacy.json'),
    en: () => import('./locales/en/privacy.json'),
  },
}
