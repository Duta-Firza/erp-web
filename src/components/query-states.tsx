import { ShieldXIcon, WifiOffIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { isApiProblem } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'

interface NoAccessStateProps {
  title?: string
  description?: string
  /** For example "Switch company" or "Back to the app". */
  action?: ReactNode
  /** The icon instead of BILO, for cards and panels with little room. */
  compact?: boolean
  className?: string
}

/**
 * The user may not see this page or data (a 403, or a missing permission in `/me`). BILO holds a
 * shield (pose `security`).
 */
export function NoAccessState({
  title,
  description,
  action,
  compact,
  className,
}: NoAccessStateProps) {
  const { t } = useTranslation()
  return (
    <EmptyState
      icon={ShieldXIcon}
      illustration={compact ? undefined : 'security'}
      illustrationSize="sm"
      title={title ?? t('states.noAccessTitle')}
      description={description ?? t('states.noAccessDescription')}
      action={action}
      className={className}
    />
  )
}

interface OfflineStateProps {
  /** The icon instead of BILO, for cards and panels with little room. */
  compact?: boolean
  className?: string
}

/** Data that has never loaded because the device is offline. BILO dozes (pose `offline`). */
export function OfflineState({ compact, className }: OfflineStateProps) {
  const { t } = useTranslation()
  return (
    <EmptyState
      icon={WifiOffIcon}
      illustration={compact ? undefined : 'offline'}
      illustrationSize="sm"
      title={t('states.offlineTitle')}
      description={t('states.offlineDescription')}
      className={className}
    />
  )
}

/** What QueryStates reads from a query (a TanStack Query result fits). */
export interface QueryLike {
  data: unknown
  isPending: boolean
  error: unknown
  fetchStatus: 'fetching' | 'paused' | 'idle'
  refetch: () => unknown
}

interface QueryStatesProps {
  query: QueryLike
  /** Skeletons shaped like the content. */
  loading: ReactNode
  /** The loaded content. */
  children: ReactNode
  /** Replaces the default no-access state (403). */
  noAccess?: ReactNode
  /** The icon forms instead of BILO, for cards, panels and pickers with little room. */
  compact?: boolean
}

/**
 * The honest states of a screen that loads data (design principle 7): skeletons while loading, an
 * offline notice when the request is waiting for the network, the no-access state for a 403, and
 * an error with a retry. Data that already loaded keeps showing during background refetches.
 */
export function QueryStates({ query, loading, children, noAccess, compact }: QueryStatesProps) {
  const { t } = useTranslation()
  if (query.isPending) {
    return query.fetchStatus === 'paused' ? <OfflineState compact={compact} /> : loading
  }
  if (query.data === undefined && query.error) {
    if (isApiProblem(query.error) && query.error.status === 403) {
      return <>{noAccess ?? <NoAccessState compact={compact} />}</>
    }
    return (
      <ErrorState
        error={query.error}
        description={problemMessage(t, query.error)}
        onRetry={() => void query.refetch()}
        compact={compact}
      />
    )
  }
  return <>{children}</>
}
