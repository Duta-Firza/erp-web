import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import { OpeningImportPage } from '@/modules/leave/manage/opening-import-page'

interface ImportSearch {
  /** The import being checked or imported. */
  importId?: string
}

/** "Impor saldo awal" (LEV-08): the PPL-04 import steps for opening balances. */
export const Route = createFileRoute('/_app/$company/leave/manage/opening-import')({
  validateSearch: (search: Record<string, unknown>): ImportSearch =>
    typeof search.importId === 'string' ? { importId: search.importId } : {},
  component: OpeningImportRoute,
})

function OpeningImportRoute() {
  const { importId } = Route.useSearch()
  const navigate = Route.useNavigate()
  const onImportChange = useCallback(
    (next: string | undefined) => void navigate({ search: next ? { importId: next } : {} }),
    [navigate],
  )
  return <OpeningImportPage importId={importId} onImportChange={onImportChange} />
}
