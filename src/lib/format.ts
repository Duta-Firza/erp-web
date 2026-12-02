import { useTranslation } from 'react-i18next'

/** BCP 47 locale for formatting dates and numbers in a UI language. */
export function formatLocale(language: string): string {
  return language === 'en' ? 'en-GB' : 'id-ID'
}

/** "2 Des 2026" / "2 Dec 2026", in the viewer's timezone unless `timeZone` is given. */
export function formatDate(iso: string, language: string, timeZone?: string): string {
  return new Intl.DateTimeFormat(formatLocale(language), { dateStyle: 'medium', timeZone }).format(
    new Date(iso),
  )
}

/** "2 Des 2026, 08.30" / "2 Dec 2026, 08:30", in the viewer's timezone unless `timeZone` is given. */
export function formatDateTime(iso: string, language: string, timeZone?: string): string {
  return new Intl.DateTimeFormat(formatLocale(language), {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone,
  }).format(new Date(iso))
}

/** The formatters above, bound to the current UI language. */
export function useFormat() {
  const { i18n } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'id'
  return {
    date: (iso: string, timeZone?: string) => formatDate(iso, language, timeZone),
    dateTime: (iso: string, timeZone?: string) => formatDateTime(iso, language, timeZone),
  }
}
