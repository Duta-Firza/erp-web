import { createFileRoute } from '@tanstack/react-router'
import { SystemStatusPage } from '@/modules/platform/system-status/system-status-page'

/** "Status sistem" (OPS-04), for holders of `platform.system_status.read`. */
export const Route = createFileRoute('/_app/group/system')({
  component: SystemStatusPage,
})
