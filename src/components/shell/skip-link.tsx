import { useTranslation } from 'react-i18next'

export const MAIN_CONTENT_ID = 'main-content'

/** First focusable element: lets keyboard users jump past the navigation. */
export function SkipLink() {
  const { t } = useTranslation()

  return (
    <a
      href={`#${MAIN_CONTENT_ID}`}
      onClick={(event) => {
        // Move focus without touching the URL, which the router owns.
        event.preventDefault()
        document.getElementById(MAIN_CONTENT_ID)?.focus()
      }}
      className="sr-only rounded-md bg-background px-4 py-3 text-sm font-medium text-foreground shadow-lg focus:not-sr-only focus:fixed focus:top-[calc(var(--safe-top)+0.5rem)] focus:left-2 focus:z-50"
    >
      {t('nav.skipToContent')}
    </a>
  )
}
