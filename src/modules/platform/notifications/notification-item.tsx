import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import type { LucideIcon } from 'lucide-react'
import {
  BellIcon,
  ClipboardListIcon,
  ClockIcon,
  ListChecksIcon,
  MessageSquareTextIcon,
  ShieldAlertIcon,
  TreePalmIcon,
  UserRoundIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  getGetUnreadNotificationCountQueryKey,
  getListNotificationsQueryKey,
  markNotificationRead,
} from '@/api/generated/endpoints/notifications/notifications'
import type { Notification as NotificationData } from '@/api/generated/model'
import { formatLocale } from '@/lib/format'
import { safeRedirect } from '@/lib/safe-redirect'
import { cn } from '@/lib/utils'
import { useMe } from '@/modules/iam/session'
import { relativeTime } from '@/modules/platform/audit/audit-range'

const categoryIcons: Record<string, LucideIcon> = {
  approvals: ListChecksIcon,
  requests: ClipboardListIcon,
  attendance: ClockIcon,
  leave: TreePalmIcon,
  account: UserRoundIcon,
  // OPS-06: new feedback (Group Super Admins) and "your feedback was handled".
  feedback: MessageSquareTextIcon,
}

/** Types with an icon of their own, instead of their category's. */
const typeIcons: Record<string, LucideIcon> = {
  // OPS-05: 2FA changes, a recovery code used, the second factor locked.
  'account.security': ShieldAlertIcon,
}

/** The icon of a notification category, with a bell for anything new. */
export function categoryIcon(category: string): LucideIcon {
  return categoryIcons[category] ?? BellIcon
}

/**
 * Opens a notification (PLT-04): marks it read, then goes to its link. A link about another
 * company carries that company's code, so the router switches company on the way.
 */
export function useOpenNotification() {
  const router = useRouter()
  const queryClient = useQueryClient()
  return (notification: NotificationData) => {
    if (!notification.readAt) {
      void markNotificationRead(notification.id)
        .catch(() => undefined)
        .finally(() => {
          void queryClient.invalidateQueries({ queryKey: getGetUnreadNotificationCountQueryKey() })
          void queryClient.invalidateQueries({ queryKey: getListNotificationsQueryKey() })
        })
    }
    void router.navigate({ href: safeRedirect(notification.url) })
  }
}

interface NotificationRowProps {
  notification: NotificationData
  onOpen: (notification: NotificationData) => void
}

/**
 * One notification: the category icon, the title, at most two lines of text, the company code
 * (for people in several companies), the relative time and an unread mark.
 */
export function NotificationRow({ notification, onOpen }: NotificationRowProps) {
  const { t, i18n } = useTranslation('platform')
  const me = useMe()
  const unread = notification.readAt === null
  const Icon = typeIcons[notification.type] ?? categoryIcon(notification.category)
  const showCompany = Boolean(notification.company) && (me?.companies.length ?? 0) > 1
  const when = relativeTime(notification.createdAt, formatLocale(i18n.resolvedLanguage ?? 'id'))

  return (
    <li>
      <a
        href={safeRedirect(notification.url)}
        onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return
          event.preventDefault()
          onOpen(notification)
        }}
        className={cn(
          'flex min-h-14 w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-accent focus-visible:outline-offset-[-2px]',
        )}
      >
        <span
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-full [&_svg]:size-5',
            unread ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground',
          )}
        >
          <Icon aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span
            className={cn('block text-sm text-pretty', unread ? 'font-semibold' : 'font-medium')}
          >
            {notification.title}
          </span>
          {notification.body && (
            <span className="line-clamp-2 text-sm text-pretty text-muted-foreground">
              {notification.body}
            </span>
          )}
          <span className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
            {showCompany && notification.company && (
              <span className="font-semibold">{notification.company.code}</span>
            )}
            <time dateTime={notification.createdAt}>{when}</time>
          </span>
        </span>
        {unread && (
          <span className="mt-1.5 flex shrink-0 items-center">
            <span aria-hidden="true" className="size-2.5 rounded-full bg-primary" />
            <span className="sr-only">{t('notifications.unread')}</span>
          </span>
        )}
      </a>
    </li>
  )
}
