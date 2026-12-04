import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import { AttendanceCorrectionStatus } from '@/api/generated/model'
import {
  CorrectionsListPage,
  type CorrectionsSearch,
} from '@/modules/attendance/corrections/corrections-list'
import { isDay } from '@/modules/people/dates'

function isStatus(value: unknown): value is AttendanceCorrectionStatus {
  return Object.values(AttendanceCorrectionStatus).some((status) => status === value)
}

/** "Koreksi" (ATT-12): every attendance correction of the company, for HR. */
export const Route = createFileRoute('/_app/$company/attendance/corrections')({
  validateSearch: (search: Record<string, unknown>): CorrectionsSearch => ({
    ...(isStatus(search.status) && { status: search.status }),
    ...(typeof search.from === 'string' && isDay(search.from) && { from: search.from }),
    ...(typeof search.to === 'string' && isDay(search.to) && { to: search.to }),
    ...(typeof search.departmentId === 'string' && { departmentId: search.departmentId }),
    ...(typeof search.q === 'string' && search.q.trim() !== '' && { q: search.q }),
  }),
  component: CorrectionsRoute,
})

function CorrectionsRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const onSearchChange = useCallback(
    (next: CorrectionsSearch) => void navigate({ search: next, replace: true }),
    [navigate],
  )
  return <CorrectionsListPage search={search} onSearchChange={onSearchChange} />
}
