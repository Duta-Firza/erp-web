import type { LeaveCategory, LeaveColor } from '@/api/generated/model'
import { cn } from '@/lib/utils'

/**
 * The colour of each leave type (LEV-01) as a small dot: an identity cue next to the type's name,
 * never the only signal. The values are mid-tone so the dot stands out in both themes.
 */
const leaveColors: Record<LeaveColor, string> = {
  blue: '#3b82f6',
  green: '#22c55e',
  amber: '#f59e0b',
  red: '#ef4444',
  purple: '#a855f7',
  teal: '#14b8a6',
  pink: '#ec4899',
  gray: '#9ca3af',
}

export const LEAVE_COLORS = Object.keys(leaveColors) as LeaveColor[]

export function leaveColorValue(color: LeaveColor): string {
  return leaveColors[color]
}

/** A colour from a response that types it as a plain string (ATT-13 days): gray when unknown. */
export function asLeaveColor(value: string): LeaveColor {
  return LEAVE_COLORS.find((color) => color === value) ?? 'gray'
}

export function LeaveColorDot({ color, className }: { color: LeaveColor; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-block size-3 shrink-0 rounded-full ring-1 ring-foreground/15',
        className,
      )}
      style={{ backgroundColor: leaveColors[color] }}
    />
  )
}

/** The order of the categories in lists and pickers: the order of the seed table (LEV-01). */
export const CATEGORY_ORDER: readonly LeaveCategory[] = [
  'annual',
  'sick',
  'menstrual',
  'maternity',
  'miscarriage',
  'paternity',
  'special',
  'long_rest',
  'religious',
  'other',
  'unpaid',
]

/** Items grouped by category in the category order, keeping each group's own order. */
export function groupByCategory<T extends { category: LeaveCategory }>(
  items: readonly T[],
): { category: LeaveCategory; items: T[] }[] {
  return CATEGORY_ORDER.map((category) => ({
    category,
    items: items.filter((item) => item.category === category),
  })).filter((group) => group.items.length > 0)
}

/** "3", "0,5", "1,5": leave days in the UI language, in steps of 0.5 or hundredths. */
export function formatDays(days: number, language: string): string {
  return new Intl.NumberFormat(language === 'en' ? 'en-GB' : 'id-ID', {
    maximumFractionDigits: 2,
  }).format(days)
}
