import { useQueryClient } from '@tanstack/react-query'
import { MailIcon, RotateCwIcon, XIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  getGetEmployeeQueryKey,
  getListEmployeesQueryKey,
} from '@/api/generated/endpoints/employees/employees'
import {
  getListInvitationsQueryKey,
  useResendInvitation,
  useRevokeInvitation,
  useSendInvitations,
} from '@/api/generated/endpoints/invitations/invitations'
import type { Employee } from '@/api/generated/model'
import { problemMessage } from '@/api/problem-message'
import { ConfirmSheet } from '@/components/confirm-sheet'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useFormat } from '@/lib/format'
import { skipReason } from './invite-result-dialog'

interface EmployeeAccountCardProps {
  employee: Employee
  /** `iam.invitation.manage` in this company, and the employment is active. */
  canManage: boolean
}

/**
 * The person's access to the app on the employee detail (IAM-03): what the account status means
 * (the badge is in the page header) and, for HR,
 * "Kirim undangan" (never invited), "Kirim ulang" (pending or expired) and "Batalkan" (pending).
 */
export function EmployeeAccountCard({ employee, canManage }: EmployeeAccountCardProps) {
  const { t } = useTranslation('iam')
  const { t: tc } = useTranslation()
  const format = useFormat()
  const queryClient = useQueryClient()
  const [confirmRevoke, setConfirmRevoke] = useState(false)
  const send = useSendInvitations()
  const resend = useResendInvitation()
  const revoke = useRevokeInvitation()
  const busy = send.isPending || resend.isPending || revoke.isPending
  const name = employee.person.fullName
  const email = employee.person.email
  const { accountStatus, invitation } = employee

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: getGetEmployeeQueryKey(employee.id) }),
      queryClient.invalidateQueries({ queryKey: getListEmployeesQueryKey() }),
      queryClient.invalidateQueries({ queryKey: getListInvitationsQueryKey() }),
    ])

  const onSend = async () => {
    try {
      const result = await send.mutateAsync({ data: { userIds: [employee.person.id] } })
      const [skipped] = result.skipped
      if (result.sent > 0) toast.success(t('invitations.sentOne', { email }))
      else if (result.notified > 0) toast.info(t('invitations.notifiedOne', { name }))
      else if (skipped) toast.error(skipReason(t, skipped.reason))
    } catch (error) {
      toast.error(problemMessage(tc, error))
    }
    await refresh()
  }

  const onResend = async () => {
    if (!invitation) return
    try {
      await resend.mutateAsync({ id: invitation.id })
      toast.success(t('invitations.resent', { email }))
    } catch (error) {
      toast.error(problemMessage(tc, error))
    }
    await refresh()
  }

  const onRevoke = async () => {
    if (!invitation) return
    try {
      await revoke.mutateAsync({ id: invitation.id })
      toast.success(t('invitations.revoked', { name }))
    } catch (error) {
      toast.error(problemMessage(tc, error))
    }
    await refresh()
  }

  const description = (() => {
    switch (accountStatus) {
      case 'active':
        return t('invitations.status.active', { name })
      case 'disabled':
        return t('invitations.status.disabled', { name })
      case 'invited':
        return invitation?.expiresAt
          ? t('invitations.status.invited', {
              sent: format.date(invitation.sentAt),
              expires: format.date(invitation.expiresAt),
            })
          : t('invitations.status.invitedNoExpiry')
      case 'expired':
        return invitation?.expiresAt
          ? t('invitations.status.expired', { date: format.date(invitation.expiresAt) })
          : t('invitations.status.expiredNoDate')
      default:
        return t('invitations.status.notInvited', { name })
    }
  })()

  const actions = canManage && accountStatus !== 'active' && accountStatus !== 'disabled' && (
    <div className="grid gap-2 sm:flex sm:flex-wrap">
      {accountStatus === 'not_invited' && (
        <Button type="button" disabled={busy} onClick={() => void onSend()}>
          <MailIcon aria-hidden="true" />
          {t('invitations.send')}
        </Button>
      )}
      {(accountStatus === 'invited' || accountStatus === 'expired') && invitation && (
        <Button
          type="button"
          variant={accountStatus === 'expired' ? 'default' : 'outline'}
          disabled={busy}
          onClick={() => void onResend()}
        >
          <RotateCwIcon aria-hidden="true" />
          {t('invitations.resend')}
        </Button>
      )}
      {accountStatus === 'invited' && invitation && (
        <Button
          type="button"
          variant="outline"
          className="text-destructive"
          disabled={busy}
          onClick={() => setConfirmRevoke(true)}
        >
          <XIcon aria-hidden="true" />
          {t('invitations.revoke')}
        </Button>
      )}
    </div>
  )

  return (
    <Card>
      <CardContent className="grid gap-4">
        <h2 className="text-base font-semibold">{t('invitations.cardTitle')}</h2>
        <p className="text-sm text-pretty text-muted-foreground">{description}</p>
        {actions}
      </CardContent>
      <ConfirmSheet
        open={confirmRevoke}
        onOpenChange={setConfirmRevoke}
        title={t('invitations.revokeTitle')}
        description={t('invitations.revokeDescription', { name, email })}
        confirmLabel={t('invitations.revoke')}
        cancelLabel={t('invitations.keep')}
        destructive
        onConfirm={() => void onRevoke()}
      />
    </Card>
  )
}
