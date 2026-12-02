import {
  CircleCheckIcon,
  CircleDashedIcon,
  CircleXIcon,
  ClockIcon,
  InfoIcon,
  type LucideIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

export type Status = 'success' | 'warning' | 'danger' | 'info' | 'neutral'

const statusStyles: Record<Status, { className: string; icon: LucideIcon }> = {
  success: { className: 'bg-success/12 text-success', icon: CircleCheckIcon },
  warning: { className: 'bg-warning/12 text-warning', icon: ClockIcon },
  danger: { className: 'bg-destructive/12 text-destructive', icon: CircleXIcon },
  info: { className: 'bg-info/12 text-info', icon: InfoIcon },
  neutral: { className: 'bg-muted text-muted-foreground', icon: CircleDashedIcon },
}

interface StatusBadgeProps {
  status: Status
  /** The visible label. Colour is never the only signal: there is always a label and an icon. */
  children: ReactNode
  icon?: LucideIcon
  className?: string
}

export function StatusBadge({ status, children, icon, className }: StatusBadgeProps) {
  const style = statusStyles[status]
  const Icon = icon ?? style.icon

  return (
    <Badge
      data-status={status}
      className={cn(
        'h-6 gap-1.5 rounded-full px-2.5 [&>svg]:size-3.5!',
        style.className,
        className,
      )}
    >
      <Icon aria-hidden="true" />
      {children}
    </Badge>
  )
}
