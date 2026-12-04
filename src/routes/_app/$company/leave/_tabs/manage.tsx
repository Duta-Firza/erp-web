import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import {
  EmploymentType,
  LeaveRequestOrigin,
  LeaveRequestStatus,
  LedgerEntryType,
} from '@/api/generated/model'
import { ManagePage, type ManageSearch } from '@/modules/leave/manage/manage-page'
import { isDay } from '@/modules/people/dates'

function oneOf<T extends string>(values: Record<string, T>, value: unknown): value is T {
  return Object.values(values).some((option) => option === value)
}

function text(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== ''
}

/** "Cuti · Kelola" (LEV-08): balances, requests and the ledger of every employee. */
export const Route = createFileRoute('/_app/$company/leave/_tabs/manage')({
  validateSearch: (search: Record<string, unknown>): ManageSearch => {
    const year = Number(search.year)
    return {
      ...((search.view === 'requests' || search.view === 'ledger') && { view: search.view }),
      ...(text(search.leaveTypeId) && { leaveTypeId: search.leaveTypeId }),
      ...(Number.isInteger(year) && year > 2000 && year < 2100 && { year }),
      ...(text(search.departmentId) && { departmentId: search.departmentId }),
      ...(text(search.workLocationId) && { workLocationId: search.workLocationId }),
      ...(oneOf(EmploymentType, search.employmentType) && {
        employmentType: search.employmentType,
      }),
      ...((search.ended === true || search.ended === 'true') && { ended: true as const }),
      ...(typeof search.from === 'string' && isDay(search.from) && { from: search.from }),
      ...(typeof search.to === 'string' && isDay(search.to) && { to: search.to }),
      ...(oneOf(LeaveRequestStatus, search.status) && { status: search.status }),
      ...(oneOf(LeaveRequestOrigin, search.origin) && { origin: search.origin }),
      ...(oneOf(LedgerEntryType, search.entryType) && { entryType: search.entryType }),
      ...(text(search.q) && { q: search.q }),
    }
  },
  component: ManageRoute,
})

function ManageRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const onSearchChange = useCallback(
    (next: ManageSearch) => void navigate({ search: next, replace: true }),
    [navigate],
  )
  return <ManagePage search={search} onSearchChange={onSearchChange} />
}
