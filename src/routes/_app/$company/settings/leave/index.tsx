import { createFileRoute } from '@tanstack/react-router'
import { LeaveTypesPage } from '@/modules/leave/types/leave-types-page'

/** "Pengaturan cuti" (LEV-01, LEV-02): the leave types, their policies and the general settings. */
export const Route = createFileRoute('/_app/$company/settings/leave/')({
  component: LeaveTypesPage,
})
