import { createFileRoute } from '@tanstack/react-router'
import { EmployeeFormPage } from '@/modules/people/employee-form-page'

export const Route = createFileRoute('/_app/$company/people/new')({
  component: () => <EmployeeFormPage />,
})
