import { CalendarDaysIcon, ListIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { AttendanceMonth } from '@/api/generated/model'
import { SegmentedControl } from '@/components/segmented-control'
import { readStorage, storageKeys, writeStorage } from '@/lib/storage'
import { AttendanceCalendar } from './calendar'
import { DayList } from './day-list'
import { MonthSummaryTiles } from './month-summary'

export type MonthViewMode = 'calendar' | 'list'

/** The Kalender/Daftar choice of this device (ATT-08), Kalender by default. */
export function storedMonthView(): MonthViewMode {
  return readStorage(storageKeys.attendanceView) === 'list' ? 'list' : 'calendar'
}

export function storeMonthView(view: MonthViewMode): void {
  writeStorage(storageKeys.attendanceView, view)
}

interface MonthViewProps {
  data: AttendanceMonth
  /** Today in the month's timezone (`YYYY-MM-DD`). */
  today: string
  view: MonthViewMode
  onViewChange: (view: MonthViewMode) => void
  selected: string | undefined
  onSelect: (date: string) => void
  /** The open day's detail: a side panel from 768 px (rendered beside), else a bottom sheet. */
  detail: (variant: 'sheet' | 'panel') => ReactNode
  isTablet: boolean
  isDesktop: boolean
}

/**
 * A month of attendance days (ATT-08, reused for team members in ATT-09): the summary tiles, the
 * Kalender/Daftar switch, then the calendar or the list, with the open day beside it from 768 px
 * or in a bottom sheet on phones.
 */
export function MonthView({
  data,
  today,
  view,
  onViewChange,
  selected,
  onSelect,
  detail,
  isTablet,
  isDesktop,
}: MonthViewProps) {
  const { t } = useTranslation('attendance')
  // The list shows the days so far, newest first; the calendar shows the plan for later days too.
  const listDays = data.days.filter((day) => day.date <= today).reverse()
  const content =
    view === 'calendar' ? (
      <AttendanceCalendar
        month={data.month}
        days={data.days}
        today={today}
        selected={selected}
        onSelect={onSelect}
      />
    ) : (
      <DayList days={listDays} selected={selected} onSelect={onSelect} isDesktop={isDesktop} />
    )

  return (
    <div className="grid min-w-0 gap-5">
      <MonthSummaryTiles summary={data.summary} />
      <SegmentedControl
        label={t('days.viewLabel')}
        value={view}
        onValueChange={(next) => {
          storeMonthView(next)
          onViewChange(next)
        }}
        options={[
          { value: 'calendar', label: t('days.calendar'), icon: CalendarDaysIcon },
          { value: 'list', label: t('days.list'), icon: ListIcon },
        ]}
      />
      {isTablet && selected ? (
        <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
          <div className="min-w-0">{content}</div>
          {detail('panel')}
        </div>
      ) : (
        content
      )}
      {!isTablet && detail('sheet')}
    </div>
  )
}
