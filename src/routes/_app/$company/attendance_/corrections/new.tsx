import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import {
  CorrectionFormPage,
  type CorrectionFormSearch,
} from '@/modules/attendance/corrections/correction-form'
import { isDay } from '@/modules/people/dates'

/**
 * "Ajukan koreksi" (ATT-12), a full page outside the Absensi tabs: `date`, HR's `employeeId`, and
 * a clock event to add back (`add` and `time`, from a refused offline event).
 */
export const Route = createFileRoute('/_app/$company/attendance_/corrections/new')({
  validateSearch: (search: Record<string, unknown>): CorrectionFormSearch => ({
    ...(typeof search.date === 'string' && isDay(search.date) && { date: search.date }),
    ...(typeof search.employeeId === 'string' && { employeeId: search.employeeId }),
    ...((search.add === 'in' || search.add === 'out') && { add: search.add }),
    ...(typeof search.time === 'string' &&
      /^\d{2}:\d{2}$/.test(search.time) && { time: search.time }),
  }),
  component: NewCorrectionRoute,
})

function NewCorrectionRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const onSearchChange = useCallback(
    (next: CorrectionFormSearch) => void navigate({ search: next, replace: true }),
    [navigate],
  )
  return <CorrectionFormPage search={search} onSearchChange={onSearchChange} />
}
