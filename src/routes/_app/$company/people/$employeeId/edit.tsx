import { createFileRoute } from '@tanstack/react-router'
import { EmployeeFormPage } from '@/modules/people/employee-form-page'

export const Route = createFileRoute('/_app/$company/people/$employeeId/edit')({
  component: EmployeeEditRoute,
})

function EmployeeEditRoute() {
  const { employeeId } = Route.useParams()
  return <EmployeeFormPage employeeId={employeeId} />
}
