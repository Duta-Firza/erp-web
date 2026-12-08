import { keepPreviousData } from '@tanstack/react-query'
import { WifiOffIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useGetMyAttendanceDay,
  useGetMyAttendanceMonth,
} from '@/api/generated/endpoints/attendance/attendance'
import { isApiProblem } from '@/api/problem'
import { EmptyState } from '@/components/empty-state'
import { MonthSwitcher } from '@/components/month-switcher'
import { QueryStates } from '@/components/query-states'
import { Skeleton } from '@/components/ui/skeleton'
import { mediaQueries } from '@/lib/media'
import { useMediaQuery } from '@/lib/use-media-query'
import { useOnlineStatus } from '@/lib/use-online-status'
import { todayIn } from '@/modules/people/dates'
import { DayDetailFrame } from '../days/day-detail'
import { monthIn } from '../days/month'
import { MonthView, storedMonthView } from '../days/month-view'

export interface MyAttendanceSearch {
  /** `YYYY-MM`; the current month when missing. */
  month?: string
  /** The open day, `YYYY-MM-DD`. */
  day?: string
}

interface MyAttendancePageProps {
  search: MyAttendanceSearch
  onSearchChange: (search: MyAttendanceSearch) => void
}

/**
 * "Absensi" for the signed-in employee (ATT-08): the month's summary, the calendar or the list,
 * and a day's detail. Members without an employment here get an empty state, and offline the last
 * loaded month stays with a notice.
 */
export function MyAttendancePage({ search, onSearchChange }: MyAttendancePageProps) {
  const { t } = useTranslation('attendance')
  const isTablet = useMediaQuery(mediaQueries.md)
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const online = useOnlineStatus()
  const [view, setView] = useState(storedMonthView)
  const month = useGetMyAttendanceMonth(search.month ? { month: search.month } : undefined, {
    query: { placeholderData: keepPreviousData },
  })
  const day = useGetMyAttendanceDay(search.day ?? '', { query: { enabled: Boolean(search.day) } })
  const data = month.data
  const timezone = data?.timezone ?? 'Asia/Jakarta'

  if (isApiProblem(month.error) && month.error.code === 'NOT_AN_EMPLOYEE') {
    return (
      <EmptyState
        illustration="thinking"
        illustrationSize="sm"
        title={t('days.notAnEmployee')}
        description={t('days.notAnEmployeeHint')}
      />
    )
  }

  return (
    <div className="grid min-w-0 gap-5">
      <MonthSwitcher
        label={t('days.monthLabel')}
        month={search.month ?? data?.month}
        min={data?.employment.joinDate.slice(0, 7)}
        max={monthIn(timezone)}
        onMonthChange={(next) => onSearchChange({ month: next })}
      />
      {!online && data && (
        <p className="flex items-start gap-2 rounded-lg bg-warning/12 px-3 py-2.5 text-sm font-medium text-warning">
          <WifiOffIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t('days.offline')}
        </p>
      )}
      <QueryStates
        query={month}
        loading={
          <div className="grid gap-3" aria-busy="true">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Skeleton className="h-16 rounded-xl" />
              <Skeleton className="h-16 rounded-xl" />
              <Skeleton className="h-16 rounded-xl" />
              <Skeleton className="h-16 rounded-xl" />
            </div>
            <Skeleton className="h-72 w-full rounded-xl" />
          </div>
        }
      >
        {data &&
          (data.days.length === 0 ? (
            <EmptyState
              illustration="empty"
              title={t('days.emptyMonth')}
              description={t('days.emptyMonthDescription')}
            />
          ) : (
            <MonthView
              data={data}
              today={todayIn(timezone)}
              view={view}
              onViewChange={setView}
              selected={search.day}
              onSelect={(date) => onSearchChange({ ...search, day: date })}
              isTablet={isTablet}
              isDesktop={isDesktop}
              detail={(variant) => (
                <DayDetailFrame
                  date={search.day}
                  variant={variant}
                  onClose={() => onSearchChange({ ...search, day: undefined })}
                  query={day}
                />
              )}
            />
          ))}
      </QueryStates>
    </div>
  )
}
