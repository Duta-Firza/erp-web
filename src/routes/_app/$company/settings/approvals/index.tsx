import { createFileRoute } from '@tanstack/react-router'
import { ApprovalFlowsPage } from '@/modules/approvals/flows/approval-flows-page'

/** "Alur persetujuan" (APR-01): who approves each kind of request in the company. */
export const Route = createFileRoute('/_app/$company/settings/approvals/')({
  component: ApprovalFlowsPage,
})
