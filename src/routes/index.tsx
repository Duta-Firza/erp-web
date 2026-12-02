import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { LanguageSwitcher } from '@/components/language-switcher'
import { useDocumentTitle } from '@/lib/use-document-title'

export const Route = createFileRoute('/')({
  component: HomePage,
})

function HomePage() {
  const { t } = useTranslation()
  useDocumentTitle(t('home.title'))

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center gap-8 px-4 py-12 md:px-8">
      <header className="space-y-2">
        <p className="text-sm font-medium text-muted-foreground">{t('app.name')}</p>
        <h1 className="text-3xl font-semibold tracking-tight">{t('home.title')}</h1>
        <p className="text-base text-muted-foreground">{t('home.description')}</p>
      </header>
      <LanguageSwitcher />
    </main>
  )
}
