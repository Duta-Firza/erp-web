import { createFileRoute } from '@tanstack/react-router'
import { LeaveTypePage } from '@/modules/leave/types/leave-type-page'

/** One leave type with its policy (LEV-01, LEV-02). */
export const Route = createFileRoute('/_app/$company/settings/leave/$leaveTypeId')({
  component: LeaveTypeRoute,
})

function LeaveTypeRoute() {
  const { leaveTypeId } = Route.useParams()
  return <LeaveTypePage key={leaveTypeId} leaveTypeId={leaveTypeId} />
}
