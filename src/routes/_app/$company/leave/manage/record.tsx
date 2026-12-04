import { createFileRoute } from '@tanstack/react-router'
import { RecordLeavePage } from '@/modules/leave/manage/record-leave-page'

interface RecordSearch {
  /** The employee, when opened from their page. */
  employeeId?: string
}

/** "Catat cuti pegawai" (LEV-08). */
export const Route = createFileRoute('/_app/$company/leave/manage/record')({
  validateSearch: (search: Record<string, unknown>): RecordSearch =>
    typeof search.employeeId === 'string' ? { employeeId: search.employeeId } : {},
  component: RecordRoute,
})

function RecordRoute() {
  const { employeeId } = Route.useSearch()
  return <RecordLeavePage key={employeeId ?? 'new'} employeeId={employeeId} />
}
