import { useTranslation } from 'react-i18next'
import type { AttendanceDay } from '@/api/generated/model'
import { DateChip } from '@/components/date-chip'
import { EmptyState } from '@/components/empty-state'
import { List } from '@/components/list'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { formatLongDay } from '../dates'
import {
  DayFlagIcons,
  DayLeaveLine,
  DayStatusBadge,
  DayTimingBadges,
  HalfLeaveBadge,
  useDayPlan,
  useHoursMinutes,
  useInOut,
} from './day-parts'

interface DayListProps {
  /** The days to list (the caller decides which: up to today, newest first). */
  days: readonly AttendanceDay[]
  selected?: string
  onSelect: (date: string) => void
  /** A table from 1024 px; cards otherwise. */
  isDesktop: boolean
}

/**
 * A month as a list (ATT-08): each day with its status, in and out times, worked hours, timing
 * badges and flag icons. Cards below 1024 px, a table on desktop.
 */
export function DayList({ days, selected, onSelect, isDesktop }: DayListProps) {
  const { t, i18n } = useTranslation('attendance')
  const language = i18n.resolvedLanguage ?? 'id'
  const hours = useHoursMinutes()
  const plan = useDayPlan()
  const inOut = useInOut()

  if (days.length === 0) {
    return <EmptyState title={t('days.noDays')} className="py-8" />
  }

  if (isDesktop) {
    return (
      <div className="overflow-hidden rounded-xl border bg-card">
        <Table className="table-fixed">
          <TableHeader>
            <TableRow>
              <TableHead className="w-44 px-4">{t('days.columns.date')}</TableHead>
              <TableHead className="w-40">{t('days.columns.status')}</TableHead>
              <TableHead className="w-36">{t('days.columns.inOut')}</TableHead>
              <TableHead className="w-28 text-right">{t('days.columns.worked')}</TableHead>
              <TableHead className="px-4">{t('days.columns.notes')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {days.map((day) => (
              <TableRow
                key={day.date}
                aria-current={selected === day.date ? 'true' : undefined}
                className="aria-[current=true]:shadow-[inset_3px_0_0_var(--primary)]"
              >
                <TableCell className="px-4">
                  <button
                    type="button"
                    onClick={() => onSelect(day.date)}
                    className="text-left font-medium underline-offset-4 hover:underline"
                  >
                    {formatLongDay(day.date, language)}
                  </button>
                </TableCell>
                <TableCell>
                  {day.status ? (
                    <DayStatusBadge status={day.status} />
                  ) : day.leave?.portion === 'full' ? (
                    <DayStatusBadge status="on_leave" />
                  ) : (
                    plan(day)
                  )}
                </TableCell>
                <TableCell className="tabular-nums">{inOut(day)}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {day.workedMinutes > 0 ? hours(day.workedMinutes) : '—'}
                </TableCell>
                <TableCell className="px-4 whitespace-normal">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <HalfLeaveBadge leave={day.leave} />
                    <DayTimingBadges day={day} />
                    <DayFlagIcons flags={day.flags} />
                  </div>
                  <DayLeaveLine leave={day.leave} className="mt-1" />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    )
  }

  return (
    <List aria-label={t('days.listLabel')}>
      {days.map((day) => (
        <li key={day.date}>
          <button
            type="button"
            onClick={() => onSelect(day.date)}
            className={cn(
              'flex min-h-14 w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-accent focus-visible:outline-offset-[-2px]',
              selected === day.date && 'shadow-[inset_3px_0_0_var(--primary)]',
            )}
          >
            <DateChip date={day.date} muted={!day.expected} />
            <div className="grid min-w-0 flex-1 gap-1">
              <p className="text-sm font-medium">{formatLongDay(day.date, language)}</p>
              <p className="text-sm text-muted-foreground tabular-nums">
                {[inOut(day), day.workedMinutes > 0 ? hours(day.workedMinutes) : undefined]
                  .filter((part) => part && part !== '—')
                  .join(' · ') || plan(day)}
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                {day.status && <DayStatusBadge status={day.status} />}
                <HalfLeaveBadge leave={day.leave} />
                <DayTimingBadges day={day} />
                <DayFlagIcons flags={day.flags} />
              </div>
              <DayLeaveLine leave={day.leave} />
            </div>
          </button>
        </li>
      ))}
    </List>
  )
}
