import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { readStorage, storageKeys, writeStorage } from '@/lib/storage'
import { defaultNS, namespaces, resources } from './resources'

export const supportedLanguages = ['id', 'en'] as const
export type Language = (typeof supportedLanguages)[number]
export const defaultLanguage: Language = 'id'

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (supportedLanguages as readonly string[]).includes(value)
}

function readStoredLanguage(): Language | undefined {
  const stored = readStorage(storageKeys.language)
  return isLanguage(stored) ? stored : undefined
}

function syncDocumentLanguage(language: string | undefined): void {
  document.documentElement.lang = isLanguage(language) ? language : defaultLanguage
}

i18n.on('languageChanged', syncDocumentLanguage)

void i18n.use(initReactI18next).init({
  resources,
  ns: namespaces,
  defaultNS,
  lng: readStoredLanguage() ?? defaultLanguage,
  fallbackLng: defaultLanguage,
  supportedLngs: supportedLanguages,
  // Resources are bundled, so initialisation is synchronous and the first render is translated.
  initAsync: false,
  interpolation: { escapeValue: false },
})

/** The language currently shown, narrowed to a supported language. */
export function currentLanguage(): Language {
  return isLanguage(i18n.resolvedLanguage) ? i18n.resolvedLanguage : defaultLanguage
}

/**
 * Follows a suggested language (the group's default on the login page, the user's own afterwards)
 * unless the user picked one on this device, which always wins. Nothing is stored.
 */
export function followSuggestedLanguage(language: unknown): void {
  if (!isLanguage(language) || readStoredLanguage() !== undefined) return
  if (currentLanguage() !== language) void i18n.changeLanguage(language)
}

/** Switches the UI language and remembers the user's choice. */
export async function changeLanguage(language: Language): Promise<void> {
  writeStorage(storageKeys.language, language)
  await i18n.changeLanguage(language)
}

export { i18n }
