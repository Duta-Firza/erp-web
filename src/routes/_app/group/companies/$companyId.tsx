import { createFileRoute } from '@tanstack/react-router'
import { CompanyDetailPage, type CompanyTab } from '@/modules/org/company-detail-page'

interface CompanySearch {
  tab?: CompanyTab
}

export const Route = createFileRoute('/_app/group/companies/$companyId')({
  validateSearch: (search: Record<string, unknown>): CompanySearch =>
    search.tab === 'admins' ? { tab: 'admins' } : {},
  component: CompanyRoute,
})

function CompanyRoute() {
  const { companyId } = Route.useParams()
  const { tab = 'profile' } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <CompanyDetailPage
      companyId={companyId}
      tab={tab}
      onTabChange={(next) =>
        void navigate({ search: next === 'admins' ? { tab: next } : {}, replace: true })
      }
    />
  )
}
