import { createFileRoute } from '@tanstack/react-router'
import { NewLeaveRequestPage } from '@/modules/leave/requests/leave-request-form'

interface NewLeaveSearch {
  type?: string
}

/** "Ajukan cuti" (LEV-04): the employee's own leave request. */
export const Route = createFileRoute('/_app/$company/leave/requests/new')({
  validateSearch: (search: Record<string, unknown>): NewLeaveSearch =>
    typeof search.type === 'string' ? { type: search.type } : {},
  component: NewLeaveRoute,
})

function NewLeaveRoute() {
  const { type } = Route.useSearch()
  return <NewLeaveRequestPage typeId={type} />
}
