import { createFileRoute } from '@tanstack/react-router'
import { ReconciliationPage } from '@/modules/leave/ledger/reconciliation-page'

/** "Rekonsiliasi" (LEV-03): whether every balance matches the ledger. */
export const Route = createFileRoute('/_app/$company/leave/manage/reconciliation')({
  component: ReconciliationPage,
})
