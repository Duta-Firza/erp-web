import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

/** Sets `document.title` to "<page> · <app name>", or the app name alone. */
export function useDocumentTitle(pageTitle?: string): void {
  const { t } = useTranslation()
  const appName = t('app.name')
  useEffect(() => {
    document.title = pageTitle ? `${pageTitle} · ${appName}` : appName
  }, [pageTitle, appName])
}
