import { useTranslation } from 'react-i18next'
import type { LeaveRequestStatus } from '@/api/generated/model'
import { type Status, StatusBadge } from '@/components/status-badge'

/*
 * A leave request's status badge, in a module of its own (OPS-08): lists show it, and importing it
 * from the request page would load that whole page with them.
 */

export const leaveStatusTone: Record<LeaveRequestStatus, Status> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
}

export function LeaveStatusBadge({ status }: { status: LeaveRequestStatus }) {
  const { t } = useTranslation('leave')
  return <StatusBadge status={leaveStatusTone[status]}>{t(`detail.status.${status}`)}</StatusBadge>
}
