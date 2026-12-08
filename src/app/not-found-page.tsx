import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { EmptyState } from '@/components/empty-state'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'

/** Rendered inside the app shell for unknown URLs. BILO searches (pose `search`). */
export function NotFoundPage() {
  const { t } = useTranslation()

  return (
    <>
      <PageHeader title={t('notFound.title')} />
      <EmptyState
        illustration="search"
        illustrationSize="sm"
        title="404"
        description={t('notFound.description')}
        action={
          <Button asChild>
            <Link to="/">{t('notFound.backHome')}</Link>
          </Button>
        }
      />
    </>
  )
}
