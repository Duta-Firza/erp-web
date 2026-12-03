import { createFileRoute } from '@tanstack/react-router'
import { ApprovalDetailPage } from '@/modules/approvals/detail/approval-detail-page'

/** One request's approval (APR-01, APR-02): its steps, history and the caller's actions. */
export const Route = createFileRoute('/_app/$company/approvals/$instanceId')({
  component: ApprovalDetailRoute,
})

function ApprovalDetailRoute() {
  const { instanceId } = Route.useParams()
  return <ApprovalDetailPage key={instanceId} instanceId={instanceId} />
}
