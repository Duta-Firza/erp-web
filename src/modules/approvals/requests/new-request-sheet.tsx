import { ClipboardPenIcon, TreePalmIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { List, ListItem } from '@/components/list'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { StatusBadge } from '@/components/status-badge'

interface NewRequestSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

/**
 * "Ajukan" (APR-02): the request types with a create form. "Cuti" (LEV-04) and "Koreksi absensi"
 * (ATT-12) open their forms once those land; a leave cancellation starts from the approved leave.
 */
export function NewRequestSheet({ open, onOpenChange }: NewRequestSheetProps) {
  const { t } = useTranslation('approvals')
  const soon = <StatusBadge status="neutral">{t('requests.comingSoon')}</StatusBadge>
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('requests.newTitle')}
      description={t('requests.newDescription')}
    >
      <List aria-label={t('requests.newTitle')}>
        <ListItem
          leading={<TreePalmIcon />}
          title={t('requests.kinds.leave_request.label')}
          description={t('requests.kinds.leave_request.description')}
          wrapDescription
          meta={soon}
        />
        <ListItem
          leading={<ClipboardPenIcon />}
          title={t('requests.kinds.attendance_correction.label')}
          description={t('requests.kinds.attendance_correction.description')}
          wrapDescription
          meta={soon}
        />
      </List>
    </ResponsiveDialog>
  )
}
