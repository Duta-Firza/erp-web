import { createFileRoute } from '@tanstack/react-router'
import { EmployeeLeavePage } from '@/modules/leave/manage/employee-leave-page'

/** An employee's leave for HR (LEV-08): balances, ledger, requests and the actions. */
export const Route = createFileRoute('/_app/$company/leave/manage/employees/$employeeId')({
  component: EmployeeLeaveRoute,
})

function EmployeeLeaveRoute() {
  const { employeeId } = Route.useParams()
  return <EmployeeLeavePage key={employeeId} employeeId={employeeId} />
}
