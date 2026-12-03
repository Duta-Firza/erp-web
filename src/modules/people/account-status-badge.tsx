import { BanIcon, CircleCheckIcon, CircleDashedIcon, MailIcon, MailWarningIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { AccountStatus, EmployeeInvitation } from '@/api/generated/model'
import { type Status, StatusBadge } from '@/components/status-badge'
import { useFormat } from '@/lib/format'

const styles = {
  not_invited: { status: 'neutral', icon: CircleDashedIcon },
  invited: { status: 'info', icon: MailIcon },
  expired: { status: 'warning', icon: MailWarningIcon },
  active: { status: 'success', icon: CircleCheckIcon },
  disabled: { status: 'danger', icon: BanIcon },
} as const satisfies Record<AccountStatus, { status: Status; icon: typeof MailIcon }>

interface AccountStatusBadgeProps {
  employee: { accountStatus: AccountStatus; invitation: EmployeeInvitation | null }
  /** Puts the date an invitation was sent in the badge (default); tables show it below instead. */
  withDate?: boolean
}

/**
 * Whether the person can sign in (IAM-03): Belum diundang, Undangan terkirim (with the date it was
 * sent), Kedaluwarsa, Aktif, or Nonaktif (disabled by a Group Super Admin, IAM-04). Colour, icon
 * and words together.
 */
export function AccountStatusBadge({ employee, withDate = true }: AccountStatusBadgeProps) {
  const { t } = useTranslation('people')
  const format = useFormat()
  const { status, icon } = styles[employee.accountStatus]
  const sentAt =
    withDate && employee.accountStatus === 'invited' ? employee.invitation?.sentAt : undefined

  return (
    <StatusBadge status={status} icon={icon}>
      <span className="sr-only">{t('accountStatus.label')}: </span>
      {sentAt
        ? t('accountStatus.invitedOn', { date: format.date(sentAt) })
        : t(`accountStatus.${employee.accountStatus}`)}
    </StatusBadge>
  )
}
