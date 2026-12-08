import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { APP_FULL_NAME, APP_NAME } from '@/app/brand'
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
  interpolation: {
    escapeValue: false,
    // The product name, from one place (BRD-01): strings say {{appName}} or {{appFullName}}.
    defaultVariables: { appName: APP_NAME, appFullName: APP_FULL_NAME },
  },
})

/** The language currently shown, narrowed to a supported language. */
export function currentLanguage(): Language {
  return isLanguage(i18n.resolvedLanguage) ? i18n.resolvedLanguage : defaultLanguage
}

/**
 * Public pages (sign in, password reset, activation): the language picked on this device wins,
 * otherwise the suggested one (the group's default). Nothing is stored.
 */
export function followSuggestedLanguage(language: unknown): void {
  const target = readStoredLanguage() ?? (isLanguage(language) ? language : undefined)
  if (target && currentLanguage() !== target) void i18n.changeLanguage(target)
}

/**
 * Signed in (PPL-05): the user's own language (`users.locale`) applies, whatever was picked on
 * this device for the public pages. Nothing is stored on the device.
 */
export function applyUserLanguage(language: unknown): void {
  if (isLanguage(language) && currentLanguage() !== language) void i18n.changeLanguage(language)
}

/** Switches the UI language and remembers the choice on this device (public pages). */
export async function changeLanguage(language: Language): Promise<void> {
  writeStorage(storageKeys.language, language)
  await i18n.changeLanguage(language)
}

export { i18n }
