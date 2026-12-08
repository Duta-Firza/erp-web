import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { APP_FULL_NAME, APP_NAME } from '@/app/brand'
import { readStorage, storageKeys, writeStorage } from '@/lib/storage'
import { defaultLanguage, isLanguage, type Language, supportedLanguages } from './languages'
import { coreLoaders, lazyLoaders } from './loaders'
import {
  coreNamespaces,
  defaultNS,
  type LazyNamespace,
  lazyNamespaces,
  resources,
} from './resources'

export { defaultLanguage, isLanguage, type Language, supportedLanguages } from './languages'

function readStoredLanguage(): Language | undefined {
  const stored = readStorage(storageKeys.language)
  return isLanguage(stored) ? stored : undefined
}

function syncDocumentLanguage(language: string | undefined): void {
  document.documentElement.lang = isLanguage(language) ? language : defaultLanguage
}

i18n.on('languageChanged', syncDocumentLanguage)

void i18n.use(initReactI18next).init({
  // i18next stores added bundles in the object it is given: a copy keeps `resources` as bundled.
  resources: { id: { ...resources.id } },
  ns: [...coreNamespaces],
  defaultNS,
  lng: defaultLanguage,
  fallbackLng: defaultLanguage,
  supportedLngs: supportedLanguages,
  // Only `id`'s core namespaces are bundled; the rest is added with addResourceBundle (OPS-07).
  partialBundledLanguages: true,
  // The bundled resources make initialisation synchronous, so the first render is translated.
  initAsync: false,
  interpolation: {
    escapeValue: false,
    // The product name, from one place (BRD-01): strings say {{appName}} or {{appFullName}}.
    defaultVariables: { appName: APP_NAME, appFullName: APP_FULL_NAME },
  },
})

/** The lazy namespaces a page asked for: switching the language loads them in the new one too. */
const requestedNamespaces = new Set<LazyNamespace>()

/** The loads still missing before `language` can be shown with every requested namespace. */
function missingLoads(language: Language): (() => Promise<void>)[] {
  const loads: (() => Promise<void>)[] = []
  if (language !== 'id' && !i18n.hasResourceBundle(language, defaultNS)) {
    loads.push(async () => {
      const bundles = await coreLoaders[language]()
      for (const [namespace, strings] of Object.entries(bundles)) {
        i18n.addResourceBundle(language, namespace, strings, true, true)
      }
    })
  }
  for (const namespace of requestedNamespaces) {
    if (!i18n.hasResourceBundle(language, namespace)) {
      loads.push(async () => {
        const module = await lazyLoaders[namespace][language]()
        i18n.addResourceBundle(language, namespace, module.default, true, true)
      })
    }
  }
  return loads
}

let latestSwitch = 0

/**
 * Shows `language`, loading its strings first if needed. When nothing is missing the switch is
 * immediate, as with bundled resources. Of overlapping switches, the last one asked for wins.
 */
function switchLanguage(language: Language): Promise<void> {
  const ticket = ++latestSwitch
  const loads = missingLoads(language)
  if (loads.length === 0) return i18n.changeLanguage(language).then(() => undefined)
  return Promise.all(loads.map((load) => load())).then(async () => {
    if (ticket === latestSwitch) await i18n.changeLanguage(language)
  })
}

/**
 * Resolves once the language picked on this device is loaded and shown. main.tsx renders after it,
 * so an English device never flashes Indonesian. A failed load (offline before the service worker
 * cached the chunk) keeps `id`.
 */
export const i18nReady: Promise<void> = (() => {
  const stored = readStoredLanguage()
  if (!stored || stored === defaultLanguage) return Promise.resolve()
  return switchLanguage(stored).catch(() => undefined)
})()

/**
 * Loads a lazy namespace in the current language. Routes call it before they render a page that
 * uses one (for example `loader: () => loadNamespace('brand')`).
 */
export async function loadNamespace(namespace: LazyNamespace): Promise<void> {
  requestedNamespaces.add(namespace)
  await Promise.all(missingLoads(currentLanguage()).map((load) => load()))
}

/** Loads every namespace in every language. Unit tests call it once, before they render. */
export async function loadAllResources(): Promise<void> {
  for (const namespace of lazyNamespaces) requestedNamespaces.add(namespace)
  await Promise.all(
    supportedLanguages.flatMap((language) => missingLoads(language).map((load) => load())),
  )
}

/** The language currently shown, narrowed to a supported language. */
export function currentLanguage(): Language {
  return isLanguage(i18n.resolvedLanguage) ? i18n.resolvedLanguage : defaultLanguage
}

/**
 * Public pages (sign in, password reset, activation): the language picked on this device wins,
 * otherwise the suggested one (the group's default). Nothing is stored.
 */
export function followSuggestedLanguage(language: unknown): Promise<void> {
  const target = readStoredLanguage() ?? (isLanguage(language) ? language : undefined)
  if (target && currentLanguage() !== target) return switchLanguage(target)
  return Promise.resolve()
}

/**
 * Signed in (PPL-05): the user's own language (`users.locale`) applies, whatever was picked on
 * this device for the public pages. Nothing is stored on the device.
 */
export function applyUserLanguage(language: unknown): Promise<void> {
  if (isLanguage(language) && currentLanguage() !== language) return switchLanguage(language)
  return Promise.resolve()
}

/** Switches the UI language and remembers the choice on this device (public pages). */
export async function changeLanguage(language: Language): Promise<void> {
  writeStorage(storageKeys.language, language)
  await switchLanguage(language)
}

export { i18n }
