import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { defaultNS, namespaces, resources } from './resources'

export const supportedLanguages = ['id', 'en'] as const
export type Language = (typeof supportedLanguages)[number]
export const defaultLanguage: Language = 'id'

const STORAGE_KEY = 'erp.language'

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (supportedLanguages as readonly string[]).includes(value)
}

function readStoredLanguage(): Language | undefined {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    return isLanguage(stored) ? stored : undefined
  } catch {
    // Storage can be unavailable (private mode, blocked cookies). Fall back to the default.
    return undefined
  }
}

function storeLanguage(language: Language): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, language)
  } catch {
    // Not persisting is acceptable: the choice still applies to this session.
  }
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

/** Switches the UI language and remembers the user's choice. */
export async function changeLanguage(language: Language): Promise<void> {
  storeLanguage(language)
  await i18n.changeLanguage(language)
}

export { i18n }
