import { createFileRoute } from '@tanstack/react-router'
import { deactivateCompany } from '@/modules/org/active-company'
import {
  type NotificationFilter,
  NotificationsPage,
} from '@/modules/platform/notifications/notification-list'

interface NotificationsSearch {
  filter?: 'unread'
}

/**
 * "Notifikasi" (PLT-04): one list for the person across the group and every company, so it lives
 * outside any company and sends no `X-Company-Id`.
 */
export const Route = createFileRoute('/_app/notifications')({
  validateSearch: (search: Record<string, unknown>): NotificationsSearch =>
    search.filter === 'unread' ? { filter: 'unread' } : {},
  beforeLoad: () => deactivateCompany(),
  component: NotificationsRoute,
})

function NotificationsRoute() {
  const { filter } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <NotificationsPage
      filter={filter ?? 'all'}
      onFilterChange={(next: NotificationFilter) =>
        void navigate({ search: next === 'unread' ? { filter: 'unread' } : {}, replace: true })
      }
    />
  )
}
