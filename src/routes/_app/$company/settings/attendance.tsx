import { createFileRoute } from '@tanstack/react-router'
import { AttendancePolicyPage } from '@/modules/attendance/policy/attendance-policy-page'

/** The company's attendance policy (ATT-03). */
export const Route = createFileRoute('/_app/$company/settings/attendance')({
  component: AttendancePolicyPage,
})
