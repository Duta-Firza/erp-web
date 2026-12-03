import { createFileRoute } from '@tanstack/react-router'
import { NewLeaveTypePage } from '@/modules/leave/types/leave-type-page'

/** A custom leave type (LEV-01), starting from the policy defaults (LEV-02). */
export const Route = createFileRoute('/_app/$company/settings/leave/new')({
  component: NewLeaveTypePage,
})
