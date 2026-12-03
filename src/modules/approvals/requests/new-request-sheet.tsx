import { ClipboardPenIcon, TreePalmIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useActiveCompany } from '@/app/navigation'
import { List, ListItem } from '@/components/list'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { StatusBadge } from '@/components/status-badge'

interface NewRequestSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

/**
 * "Ajukan" (APR-02): the request types with a create form. "Cuti" opens the leave form (LEV-04);
 * "Koreksi absensi" (ATT-12) follows. A leave cancellation starts from the approved leave.
 */
export function NewRequestSheet({ open, onOpenChange }: NewRequestSheetProps) {
  const { t } = useTranslation('approvals')
  const company = useActiveCompany()
  const code = company?.code.toLowerCase() ?? ''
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
          to="/$company/leave/requests/new"
          params={{ company: code }}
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
