import { type ErrorComponentProps, useRouter } from '@tanstack/react-router'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { problemMessage } from '@/api/problem-message'
import { ErrorState } from '@/components/error-state'
import { reportError } from '@/lib/monitoring'

/**
 * The router's default error page: a page that failed to load or render shows BILO's error state
 * in place of its content, with a retry, and the error is reported (OPS-04).
 */
export function RouteErrorPage({ error, reset }: ErrorComponentProps) {
  const { t } = useTranslation()
  const router = useRouter()
  useEffect(() => reportError(error, { tags: { source: 'route' } }), [error])
  return (
    <ErrorState
      error={error}
      description={problemMessage(t, error)}
      onRetry={() => {
        reset()
        void router.invalidate()
      }}
    />
  )
}
