import { createFileRoute } from '@tanstack/react-router'
import { EmployeeImportPage } from '@/modules/people/import/employee-import-page'

interface ImportSearch {
  /** The import being reviewed or running, so a reload resumes it. */
  id?: string
}

/** Bulk employee import (PPL-04), from the employee list's overflow menu. */
export const Route = createFileRoute('/_app/$company/people/import')({
  validateSearch: (search: Record<string, unknown>): ImportSearch =>
    typeof search.id === 'string' && search.id !== '' ? { id: search.id } : {},
  component: ImportRoute,
})

function ImportRoute() {
  const { id } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <EmployeeImportPage
      importId={id}
      onImportChange={(next) => void navigate({ search: next ? { id: next } : {}, replace: true })}
    />
  )
}
