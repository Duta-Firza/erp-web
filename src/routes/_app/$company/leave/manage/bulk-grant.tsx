import { createFileRoute } from '@tanstack/react-router'
import { BulkGrantPage } from '@/modules/leave/manage/bulk-grant-page'

/** "Beri hak cuti massal" (LEV-08). */
export const Route = createFileRoute('/_app/$company/leave/manage/bulk-grant')({
  component: BulkGrantPage,
})
