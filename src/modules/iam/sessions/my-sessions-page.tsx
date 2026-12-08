import { useQueryClient } from '@tanstack/react-query'
import { LogOutIcon, MonitorSmartphoneIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  getListMySessionsQueryKey,
  useListMySessions,
  useRevokeMyOtherSessions,
  useRevokeMySession,
} from '@/api/generated/endpoints/me/me'
import type { MySession } from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { ConfirmSheet } from '@/components/confirm-sheet'
import { EmptyState } from '@/components/empty-state'
import { List, ListItem } from '@/components/list'
import { PageHeader } from '@/components/page-header'
import { QueryStates } from '@/components/query-states'
import { StatusBadge } from '@/components/status-badge'
import { StickyActionBar } from '@/components/sticky-action-bar'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { pageHelp } from '@/modules/help/content/page-help'
import { AccountBackLink } from '@/modules/people/account/account-layout'
import { DeviceIcon, deviceLabel, sessionDescription, signedInAt } from './session-device'

/**
 * "Perangkat & sesi" (IAM-04): the user's active sessions, the current one first and marked
 * "Perangkat ini". Any other one can be signed out ("Keluar", after a confirmation), or all of them
 * at once. A signed-out device gets 401 on its next request and lands on the login page.
 */
export function MySessionsPage() {
  const { t, i18n } = useTranslation('iam')
  const { t: tc } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'id'
  const queryClient = useQueryClient()
  const sessions = useListMySessions()
  const revoke = useRevokeMySession()
  const revokeOthers = useRevokeMyOtherSessions()
  const [revoking, setRevoking] = useState<MySession>()
  const [confirmOthers, setConfirmOthers] = useState(false)
  const items = sessions.data?.data ?? []
  const others = items.filter((session) => !session.current)

  const refresh = () => queryClient.invalidateQueries({ queryKey: getListMySessionsQueryKey() })

  const onRevoke = async (session: MySession) => {
    const device = deviceLabel(t, session.device)
    try {
      await revoke.mutateAsync({ id: session.id })
      toast.success(t('sessions.revoked', { device }))
    } catch (error) {
      // Already signed out elsewhere, or expired in the meantime: the list catches up.
      if (isApiProblem(error) && error.status === 404) toast.info(t('sessions.gone'))
      else toast.error(problemMessage(tc, error))
    }
    await refresh()
  }

  const onRevokeOthers = async () => {
    try {
      const { revoked } = await revokeOthers.mutateAsync()
      toast.success(t('sessions.revokedOthers', { count: revoked }))
    } catch (error) {
      toast.error(problemMessage(tc, error))
    }
    await refresh()
  }

  return (
    <>
      <AccountBackLink />
      <PageHeader
        help={pageHelp.sessions}
        title={t('sessions.title')}
        description={t('sessions.description')}
      />
      <QueryStates
        query={sessions}
        loading={
          <div className="grid gap-2" aria-busy="true">
            <Skeleton className="h-20 w-full rounded-xl" />
            <Skeleton className="h-20 w-full rounded-xl" />
          </div>
        }
      >
        {items.length === 0 ? (
          <EmptyState icon={MonitorSmartphoneIcon} title={t('sessions.empty')} />
        ) : (
          <div className="grid max-w-2xl gap-4">
            <List aria-label={t('sessions.list')}>
              {items.map((session) => {
                const device = deviceLabel(t, session.device)
                return (
                  <ListItem
                    key={session.id}
                    leading={<DeviceIcon device={session.device} />}
                    title={device}
                    description={sessionDescription(t, session, language)}
                    wrapDescription
                    meta={
                      <>
                        {session.current && (
                          <StatusBadge status="success">{t('sessions.current')}</StatusBadge>
                        )}
                        <span className="text-xs text-muted-foreground">
                          {signedInAt(t, session.createdAt, language)}
                        </span>
                      </>
                    }
                    trailing={
                      !session.current && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="max-lg:h-11"
                          disabled={revoke.isPending}
                          onClick={() => setRevoking(session)}
                        >
                          {t('sessions.revoke')}
                          <span className="sr-only"> {device}</span>
                        </Button>
                      )
                    }
                  />
                )
              })}
            </List>
            {others.length === 0 && (
              <p className="text-sm text-muted-foreground">{t('sessions.onlyThis')}</p>
            )}
          </div>
        )}
      </QueryStates>
      {others.length > 0 && (
        <StickyActionBar>
          <Button
            type="button"
            variant="outline"
            className="text-destructive"
            disabled={revokeOthers.isPending}
            onClick={() => setConfirmOthers(true)}
          >
            <LogOutIcon aria-hidden="true" />
            {t('sessions.revokeOthers')}
          </Button>
        </StickyActionBar>
      )}
      <ConfirmSheet
        open={revoking !== undefined}
        onOpenChange={(open) => !open && setRevoking(undefined)}
        title={t('sessions.revokeTitle')}
        description={
          revoking && t('sessions.revokeDescription', { device: deviceLabel(t, revoking.device) })
        }
        confirmLabel={t('sessions.revoke')}
        destructive
        onConfirm={() => revoking && void onRevoke(revoking)}
      />
      <ConfirmSheet
        open={confirmOthers}
        onOpenChange={setConfirmOthers}
        title={t('sessions.revokeOthersTitle')}
        description={t('sessions.revokeOthersDescription', { count: others.length })}
        confirmLabel={t('sessions.revokeOthers')}
        destructive
        onConfirm={() => void onRevokeOthers()}
      />
    </>
  )
}
