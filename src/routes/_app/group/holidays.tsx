import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import { GroupHolidaysPage } from '@/modules/attendance/holidays/group-holidays-page'
import {
  type HolidaysSearch,
  validateHolidaysSearch,
} from '@/modules/attendance/holidays/holiday-search'

/** The group calendar of national holidays and collective leave (ATT-01). */
export const Route = createFileRoute('/_app/group/holidays')({
  validateSearch: validateHolidaysSearch,
  component: GroupHolidaysRoute,
})

function GroupHolidaysRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const onSearchChange = useCallback(
    (next: HolidaysSearch) => void navigate({ search: next, replace: true }),
    [navigate],
  )
  return <GroupHolidaysPage search={search} onSearchChange={onSearchChange} />
}
