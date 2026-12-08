import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { EmptyState } from '@/components/empty-state'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'

interface CompanyUnavailableProps {
  code: string
  reason: 'not-found' | 'no-access'
}

/** A company URL the user cannot use (ORG-03): unknown code, or a company they cannot open. */
export function CompanyUnavailable({ code, reason }: CompanyUnavailableProps) {
  const { t } = useTranslation('org')
  const upper = code.toUpperCase()
  const title =
    reason === 'not-found' ? t('unavailable.notFoundTitle') : t('unavailable.noAccessTitle')

  return (
    <>
      <PageHeader title={title} />
      <EmptyState
        illustration={reason === 'not-found' ? 'search' : 'security'}
        illustrationSize={reason === 'not-found' ? 'md' : 'sm'}
        title={title}
        description={
          reason === 'not-found'
            ? t('unavailable.notFoundDescription', { code: upper })
            : t('unavailable.noAccessDescription', { code: upper })
        }
        action={
          <Button asChild>
            <Link to="/">{t('unavailable.switch')}</Link>
          </Button>
        }
      />
    </>
  )
}
