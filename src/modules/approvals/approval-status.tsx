import { useTranslation } from 'react-i18next'
import type { ApprovalStatus } from '@/api/generated/model'
import { type Status, StatusBadge } from '@/components/status-badge'

/*
 * An instance's outcome as a status badge (Menunggu, Disetujui, Ditolak, Dibatalkan), in a module
 * of its own (OPS-08): lists show it without loading the timeline's code.
 */

export const approvalStatusTone: Record<ApprovalStatus, Status> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
}

export function ApprovalStatusBadge({ status }: { status: ApprovalStatus }) {
  const { t } = useTranslation('approvals')
  return <StatusBadge status={approvalStatusTone[status]}>{t(`status.${status}`)}</StatusBadge>
}
