import { createFileRoute } from '@tanstack/react-router'
import { EmployeeDetailPage, type EmployeeTab } from '@/modules/people/employee-detail-page'

export const Route = createFileRoute('/_app/$company/people/$employeeId/')({
  validateSearch: (search: Record<string, unknown>): { tab?: EmployeeTab } =>
    search.tab === 'positions' || search.tab === 'schedule' ? { tab: search.tab } : {},
  component: EmployeeDetailRoute,
})

function EmployeeDetailRoute() {
  const { employeeId } = Route.useParams()
  const { tab } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <EmployeeDetailPage
      employeeId={employeeId}
      tab={tab ?? 'employment'}
      onTabChange={(next) =>
        void navigate({ search: next === 'employment' ? {} : { tab: next }, replace: true })
      }
    />
  )
}
