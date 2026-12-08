import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import { CompanyHolidaysPage } from '@/modules/attendance/holidays/company-holidays-page'
import {
  type HolidaysSearch,
  validateHolidaysSearch,
} from '@/modules/attendance/holidays/holiday-search'

/** The company's holiday calendar (ATT-01). */
export const Route = createFileRoute('/_app/$company/settings/holidays')({
  validateSearch: validateHolidaysSearch,
  component: CompanyHolidaysRoute,
})

function CompanyHolidaysRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const onSearchChange = useCallback(
    (next: HolidaysSearch) => void navigate({ search: next, replace: true }),
    [navigate],
  )
  return <CompanyHolidaysPage search={search} onSearchChange={onSearchChange} />
}
