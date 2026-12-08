import { useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  KeyRoundIcon,
  MonitorSmartphoneIcon,
  RefreshCwIcon,
  ShieldCheckIcon,
  ShieldOffIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  getGetMeQueryKey,
  getGetMyMfaQueryKey,
  useDisableMyMfa,
  useGetMyMfa,
  useRegenerateMyRecoveryCodes,
} from '@/api/generated/endpoints/me/me'
import type { MyMfa } from '@/api/generated/model'
import { List, ListItem } from '@/components/list'
import { PageHeader } from '@/components/page-header'
import { QueryStates } from '@/components/query-states'
import { RecoveryCodeList } from '@/components/recovery-code-list'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useFormat } from '@/lib/format'
import { pageHelp } from '@/modules/help/content/page-help'
import { AccountBackLink } from '@/modules/people/account/account-layout'
import { useMe } from '../session'
import { PasswordConfirmSheet } from './password-confirm-sheet'
import { RECOVERY_CODES_LOW } from './recovery'

type PendingAction = 'regenerate' | 'disable'

/**
 * "Keamanan" (OPS-05), a section of "Akun saya": whether 2FA is on and since when, whether the
 * user's roles require it, how many recovery codes are left (a warning at 3 or fewer), and the
 * actions "Aktifkan", "Buat ulang kode pemulihan" and "Nonaktifkan" (not shown while required),
 * each confirming with the password when the session is not recent.
 */
export function SecurityPage() {
  const { t } = useTranslation('iam')
  const mfa = useGetMyMfa()

  return (
    <>
      <AccountBackLink />
      <PageHeader
        help={pageHelp.security}
        title={t('mfa.security.title')}
        description={t('mfa.security.description')}
      />
      <div className="grid max-w-2xl gap-8">
        <QueryStates
          query={mfa}
          loading={
            <div className="grid gap-4" aria-busy="true">
              <Skeleton className="h-36 w-full rounded-xl" />
              <Skeleton className="h-20 w-full rounded-xl" />
            </div>
          }
        >
          {mfa.data && <SecurityStatus mfa={mfa.data} />}
        </QueryStates>
        <section aria-labelledby="security-related" className="grid gap-3">
          <h2 id="security-related" className="text-base font-semibold">
            {t('mfa.security.related')}
          </h2>
          <RelatedLinks />
        </section>
      </div>
    </>
  )
}

function RelatedLinks() {
  const { t } = useTranslation()
  return (
    <List>
      <ListItem
        leading={<KeyRoundIcon />}
        title={t('accountArea.items.password')}
        description={t('accountArea.descriptions.password')}
        to="/account/password"
      />
      <ListItem
        leading={<MonitorSmartphoneIcon />}
        title={t('accountArea.items.sessions')}
        description={t('accountArea.descriptions.sessions')}
        to="/account/sessions"
      />
    </List>
  )
}

function SecurityStatus({ mfa }: { mfa: MyMfa }) {
  const { t } = useTranslation('iam')
  const format = useFormat()
  const me = useMe()
  const queryClient = useQueryClient()
  const regenerate = useRegenerateMyRecoveryCodes()
  const disable = useDisableMyMfa()
  const [pending, setPending] = useState<PendingAction>()
  const [newCodes, setNewCodes] = useState<string[]>()
  const remaining = mfa.recoveryCodesRemaining ?? 0
  const low = mfa.enabled && remaining <= RECOVERY_CODES_LOW

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: getGetMyMfaQueryKey() }),
      queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() }),
    ])

  const onConfirm = async (currentPassword: string | undefined) => {
    const data = currentPassword === undefined ? {} : { currentPassword }
    if (pending === 'regenerate') {
      const { recoveryCodes } = await regenerate.mutateAsync({ data })
      setPending(undefined)
      setNewCodes(recoveryCodes)
    } else {
      await disable.mutateAsync({ data })
      setPending(undefined)
      toast.success(t('mfa.security.disabled'))
    }
    await refresh()
  }

  const status = mfa.enabled ? (
    <StatusBadge status="success" icon={ShieldCheckIcon}>
      {t('mfa.security.on')}
    </StatusBadge>
  ) : (
    <StatusBadge status="neutral" icon={ShieldOffIcon}>
      {t('mfa.security.off')}
    </StatusBadge>
  )

  return (
    <div className="grid gap-4">
      <Card>
        <CardContent className="grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold">{t('mfa.security.twoFactor')}</h2>
            <div className="flex flex-wrap gap-2">
              {status}
              {mfa.required && (
                <StatusBadge status="info">{t('mfa.security.required')}</StatusBadge>
              )}
            </div>
          </div>
          <p className="text-sm text-pretty text-muted-foreground">
            {mfa.enabled && mfa.enabledAt
              ? t('mfa.security.since', { date: format.date(mfa.enabledAt) })
              : mfa.required
                ? t('mfa.security.requiredText')
                : t('mfa.security.offText')}
          </p>
          <div className="grid gap-2 md:flex md:flex-wrap">
            {!mfa.enabled && (
              <Button asChild>
                <Link to="/account/security/setup">
                  <ShieldCheckIcon aria-hidden="true" />
                  {t('mfa.security.enable')}
                </Link>
              </Button>
            )}
            {mfa.enabled && !mfa.required && (
              <Button type="button" variant="outline" onClick={() => setPending('disable')}>
                <ShieldOffIcon aria-hidden="true" />
                {t('mfa.security.disable')}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {mfa.enabled && (
        <Card>
          <CardContent className="grid gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold">
                {t('mfa.security.recoveryCodes')}
                <span className="font-normal text-muted-foreground">
                  {' · '}
                  {t('mfa.security.remaining', { count: remaining })}
                </span>
              </h2>
              {low && (
                <StatusBadge status="warning" icon={TriangleAlertIcon}>
                  {t('mfa.security.low')}
                </StatusBadge>
              )}
            </div>
            {low && <p className="text-sm text-pretty">{t('mfa.security.lowText')}</p>}
            <Button
              type="button"
              variant={low ? 'default' : 'outline'}
              className="md:w-fit"
              onClick={() => setPending('regenerate')}
            >
              <RefreshCwIcon aria-hidden="true" />
              {t('mfa.security.regenerate')}
            </Button>
          </CardContent>
        </Card>
      )}

      <PasswordConfirmSheet
        open={pending !== undefined}
        onOpenChange={(open) => !open && setPending(undefined)}
        title={
          pending === 'disable' ? t('mfa.security.disableTitle') : t('mfa.security.regenerateTitle')
        }
        description={
          pending === 'disable'
            ? t('mfa.security.disableDescription')
            : t('mfa.security.regenerateDescription')
        }
        confirmLabel={
          pending === 'disable' ? t('mfa.security.disable') : t('mfa.security.regenerateConfirm')
        }
        destructive={pending === 'disable'}
        passwordRequired={mfa.reauthRequired}
        onConfirm={onConfirm}
      />

      <ResponsiveDialog
        open={newCodes !== undefined}
        onOpenChange={(open) => !open && setNewCodes(undefined)}
        title={t('mfa.security.newCodesTitle')}
        description={t('mfa.security.newCodesText')}
        footer={
          <Button type="button" onClick={() => setNewCodes(undefined)}>
            {t('mfa.setup.finish')}
          </Button>
        }
      >
        {newCodes && (
          <RecoveryCodeList
            codes={newCodes}
            fileHeading={t('mfa.setup.fileHeading', { email: me?.user.email ?? '' })}
          />
        )}
      </ResponsiveDialog>
    </div>
  )
}
