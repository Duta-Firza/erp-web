import { createFileRoute, notFound } from '@tanstack/react-router'
import { FlowEditorPage } from '@/modules/approvals/flows/flow-editor-page'
import { isApprovalRequestType } from '@/modules/approvals/labels'

/** One request type's approval flow (APR-01): its steps, the setting and "Coba alur". */
export const Route = createFileRoute('/_app/$company/settings/approvals/$requestType')({
  beforeLoad: ({ params }) => {
    if (!isApprovalRequestType(params.requestType)) throw notFound()
  },
  component: FlowEditorRoute,
})

function FlowEditorRoute() {
  const { requestType } = Route.useParams()
  if (!isApprovalRequestType(requestType)) return null
  return <FlowEditorPage key={requestType} requestType={requestType} />
}
