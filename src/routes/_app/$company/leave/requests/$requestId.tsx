import { createFileRoute } from '@tanstack/react-router'
import { LeaveRequestPage } from '@/modules/leave/requests/leave-request-page'

/** One leave request (LEV-05): its days, balance effect, approval and actions. */
export const Route = createFileRoute('/_app/$company/leave/requests/$requestId')({
  component: LeaveRequestRoute,
})

function LeaveRequestRoute() {
  const { requestId } = Route.useParams()
  return <LeaveRequestPage key={requestId} requestId={requestId} />
}
