import { createFileRoute } from '@tanstack/react-router'
import { NotificationSettingsPage } from '@/modules/platform/notifications/notification-settings-page'

/** "Notifikasi" in the account area (PLT-04): push on this device and the channels per type. */
export const Route = createFileRoute('/_app/account/notifications')({
  component: NotificationSettingsPage,
})
