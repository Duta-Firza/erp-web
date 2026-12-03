import { cn } from '@/lib/utils'

interface CountBadgeProps {
  count: number
  /** Above this, the badge shows "9+" (or `${max}+`). */
  max?: number
  className?: string
}

/** The text a count badge shows: the number, or "9+" above `max`. */
export function countLabel(count: number, max = 9): string {
  return count > max ? `${max}+` : String(count)
}

/**
 * A small count on an icon or a navigation item (unread notifications, waiting approvals). It is
 * decorative: the control it sits on carries the count in its accessible name. Renders nothing at 0.
 */
export function CountBadge({ count, max = 9, className }: CountBadgeProps) {
  if (count <= 0) return null
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1.5 text-xs leading-none font-semibold text-destructive-foreground tabular-nums',
        className,
      )}
    >
      {countLabel(count, max)}
    </span>
  )
}
