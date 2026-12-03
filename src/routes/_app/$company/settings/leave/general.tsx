import { createFileRoute } from '@tanstack/react-router'
import { LeaveSettingsPage } from '@/modules/leave/settings/leave-settings-page'

/** The company's general leave settings (LEV-02): the leave year, start date and warnings. */
export const Route = createFileRoute('/_app/$company/settings/leave/general')({
  component: LeaveSettingsPage,
})
