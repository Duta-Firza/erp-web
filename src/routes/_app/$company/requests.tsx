import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import { ApprovalStatus } from '@/api/generated/model'
import { isApprovalRequestType } from '@/modules/approvals/labels'
import {
  MyRequestsPage,
  type MyRequestsSearch,
} from '@/modules/approvals/requests/my-requests-page'

/** "Pengajuan" (APR-02): my own requests in this company, across every request type. */
export const Route = createFileRoute('/_app/$company/requests')({
  validateSearch: (search: Record<string, unknown>): MyRequestsSearch => ({
    ...(typeof search.type === 'string' &&
      isApprovalRequestType(search.type) && { type: search.type }),
    ...(typeof search.status === 'string' &&
      (Object.values(ApprovalStatus) as string[]).includes(search.status) && {
        status: search.status as ApprovalStatus,
      }),
  }),
  component: RequestsRoute,
})

function RequestsRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const onSearchChange = useCallback(
    (next: MyRequestsSearch) => void navigate({ search: next, replace: true }),
    [navigate],
  )
  return <MyRequestsPage search={search} onSearchChange={onSearchChange} />
}
