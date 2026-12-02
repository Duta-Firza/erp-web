import { createFileRoute } from '@tanstack/react-router'
import { GroupSettingsPage } from '@/modules/org/group-settings-page'

export const Route = createFileRoute('/_app/group/settings')({
  component: GroupSettingsPage,
})
