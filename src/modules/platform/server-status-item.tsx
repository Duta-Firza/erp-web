import { ServerIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useGetHealth } from '@/api/generated/endpoints/health/health'
import { problemMessage } from '@/api/problem-message'
import { ListItem } from '@/components/list'
import { type Status, StatusBadge } from '@/components/status-badge'

type ServerState = 'checking' | 'online' | 'unavailable' | 'offline'

const badgeStatus: Record<ServerState, Status> = {
  checking: 'neutral',
  online: 'success',
  unavailable: 'danger',
  offline: 'warning',
}

/** Whether the API answers, from the generated liveness query. Rechecks every minute. */
export function ServerStatusItem() {
  const { t } = useTranslation()
  const health = useGetHealth({ query: { refetchInterval: 60_000 } })

  const state: ServerState = health.isSuccess
    ? 'online'
    : health.isFetching
      ? 'checking'
      : health.isPaused
        ? 'offline'
        : health.isError
          ? 'unavailable'
          : 'checking'

  return (
    <ListItem
      leading={<ServerIcon />}
      title={t('serverStatus.label')}
      wrapDescription
      description={
        state === 'online'
          ? t('serverStatus.onlineDescription')
          : state === 'unavailable'
            ? problemMessage(t, health.error)
            : undefined
      }
      trailing={<StatusBadge status={badgeStatus[state]}>{t(`serverStatus.${state}`)}</StatusBadge>}
    />
  )
}
