import { Link } from '@tanstack/react-router'
import { BellIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CountBadge } from '@/components/count-badge'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { NotificationPanel } from './notification-list'
import { useUnreadCount } from './use-unread-count'

interface NotificationBellProps {
  /**
   * `topBar`: the mobile top app bar, a link to the full-screen list. `header`: the content header
   * from 768 px, which opens a panel.
   */
  variant: 'topBar' | 'header'
  className?: string
}

/**
 * The bell (PLT-04): the unread count across the group and every company the user can open ("9+"
 * above nine), named "Notifikasi, 3 belum dibaca" for screen readers.
 */
export function NotificationBell({ variant, className }: NotificationBellProps) {
  const { t } = useTranslation('platform')
  const count = useUnreadCount() ?? 0
  const [open, setOpen] = useState(false)
  const label =
    count > 0 ? t('notifications.bell.labelUnread', { count }) : t('notifications.bell.label')
  const icon = (
    <span className="relative flex">
      <BellIcon className="size-5" aria-hidden="true" />
      <CountBadge count={count} className="absolute -top-2 -right-2.5" />
    </span>
  )

  if (variant === 'topBar') {
    return (
      <Button variant="ghost" size="icon" className={cn('size-11', className)} asChild>
        <Link to="/notifications" aria-label={label}>
          {icon}
        </Link>
      </Button>
    )
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={label}
          className={cn('size-11 lg:size-10', className)}
        >
          {icon}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={6}
        className="w-[min(400px,calc(100vw-2rem))] gap-0 overflow-hidden p-0"
      >
        <NotificationPanel onNavigate={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  )
}
