import { type ErrorComponentProps, useRouter } from '@tanstack/react-router'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { problemMessage } from '@/api/problem-message'
import { BrandMark } from '@/components/brand-mark'
import { ErrorState } from '@/components/error-state'
import { reportError } from '@/lib/monitoring'
import { useDocumentTitle } from '@/lib/use-document-title'

/**
 * Shown instead of the app when the signed-in user cannot be loaded for a reason other than a
 * missing session (offline on first launch, server error). Retrying re-runs the route guard.
 */
export function SessionErrorPage({ error }: ErrorComponentProps) {
  const { t } = useTranslation('iam')
  const { t: tc } = useTranslation()
  const router = useRouter()
  useDocumentTitle(t('session.loadErrorTitle'))
  // Offline and API problems below 500 are not reported (src/lib/monitoring.ts).
  useEffect(() => reportError(error, { tags: { source: 'route' } }), [error])

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-background px-page pt-(--safe-top) pb-(--safe-bottom)">
      <div className="flex items-center gap-3">
        <BrandMark />
        <span className="text-base font-semibold">{tc('app.name')}</span>
      </div>
      <ErrorState
        className="w-full max-w-md"
        title={t('session.loadErrorTitle')}
        error={error}
        description={problemMessage(tc, error)}
        onRetry={() => void router.invalidate()}
      />
    </main>
  )
}
