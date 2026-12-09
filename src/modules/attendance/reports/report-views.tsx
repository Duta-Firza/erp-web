import { Link } from '@tanstack/react-router'
import {
  ClipboardPenIcon,
  CrosshairIcon,
  FilePenLineIcon,
  MapPinOffIcon,
  WifiOffIcon,
} from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  getListAttendanceDailyReportQueryKey,
  getListAttendanceEventsReportQueryKey,
  getListAttendanceRecapQueryKey,
  listAttendanceDailyReport,
  listAttendanceEventsReport,
  listAttendanceRecap,
} from '@/api/generated/endpoints/attendance/attendance'
import type {
  AttendanceDailyRow,
  AttendanceEventRow,
  AttendanceRecapRow,
  AttendanceReportEmployee,
  AttendanceReportPlace,
  ListAttendanceDailyReportParams,
  ListAttendanceEventsReportParams,
  ListAttendanceRecapParams,
} from '@/api/generated/model'
import { useCursorList } from '@/api/use-cursor-list'
import { EmptyState } from '@/components/empty-state'
import { QueryStates } from '@/components/query-states'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatLocale } from '@/lib/format'
import { cn } from '@/lib/utils'
import { formatDay } from '@/modules/people/dates'
import { flagStatus } from '../clock/event-row'
import { formatCoordinates, placeWords } from '../clock/place'
import { formatLongDay, formatTime } from '../dates'
import {
  DayFlagIcons,
  DayLeaveLine,
  DayStatusBadge,
  DayTimingBadges,
  HalfLeaveBadge,
  useHoursMinutes,
} from '../days/day-parts'
import { HrClockOutSheet, type IncompleteDay } from '../days/hr-clock-out-sheet'
import { dayTimes } from '../schedules/schedule-format'
import { REPORT_PAGE_SIZE } from './report-search'

/** What every view needs besides its filters. */
interface ViewContext {
  isDesktop: boolean
  /** The company code in links. */
  code: string
  /** Names link to the person's month (ATT-09) with `attendance.record.read`. */
  canOpenPerson: boolean
}

type CursorList<T> = ReturnType<typeof useCursorList<T>>

/** The loading, error, empty and "Muat lebih banyak" states every view shares. */
function ReportList<T>({
  list,
  children,
}: {
  list: CursorList<T>
  children: (items: T[]) => ReactNode
}) {
  const { t } = useTranslation('attendance')
  const { t: tc } = useTranslation()
  const items = list.items ?? []
  return (
    <QueryStates
      query={list}
      loading={
        <div className="grid gap-2" aria-busy="true">
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
        </div>
      }
    >
      {items.length === 0 ? (
        <EmptyState
          illustration="search"
          title={t('reports.empty')}
          description={t('reports.emptyDescription')}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {children(items)}
          {list.hasNextPage && (
            <Button
              type="button"
              variant="outline"
              className="justify-self-center"
              disabled={list.isFetchingNextPage}
              onClick={() => void list.fetchNextPage()}
            >
              {tc('actions.loadMore')}
            </Button>
          )}
        </div>
      )}
    </QueryStates>
  )
}

/** "DF-002 · Keuangan". */
function employeeLine(employee: AttendanceReportEmployee): string {
  return [employee.employeeNo, employee.department?.name].filter(Boolean).join(' · ')
}

interface PersonNameProps {
  employee: AttendanceReportEmployee
  context: ViewContext
  /** The month (and day) to open. */
  month: string
  day?: string
  className?: string
}

/** The person's name, linking to their month when the viewer may read records. */
function PersonName({ employee, context, month, day, className }: PersonNameProps) {
  if (!context.canOpenPerson) {
    return <span className={cn('font-medium', className)}>{employee.fullName}</span>
  }
  return (
    <Link
      to="/$company/attendance/team/$employeeId"
      params={{ company: context.code, employeeId: employee.employeeId }}
      search={{ month, ...(day && { day }) }}
      className={cn('font-medium underline-offset-4 hover:underline', className)}
    >
      {employee.fullName}
    </Link>
  )
}

/** Sticky header cells (the table container lets them stick to the page). */
const headClass =
  'sticky top-(--header-height) z-10 h-auto bg-card py-2 align-bottom whitespace-normal'

function ReportTable({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="overflow-clip rounded-xl border bg-card">
      <Table aria-label={label} className="table-fixed" containerClassName="overflow-visible">
        {children}
      </Table>
    </div>
  )
}

/* ---------------------------------------------------------------- Rekap */

interface RecapViewProps extends ViewContext {
  params: ListAttendanceRecapParams
  /** Eleven columns need 1280 px: cards in two columns until then. */
  isWide: boolean
}

/** "Rekap": one row per employee over the period. */
export function RecapView({ params, isWide, ...context }: RecapViewProps) {
  const list = useCursorList({
    queryKey: getListAttendanceRecapQueryKey({ ...params, limit: REPORT_PAGE_SIZE }),
    fetchPage: (cursor, signal) =>
      listAttendanceRecap({ ...params, limit: REPORT_PAGE_SIZE, cursor }, { signal }),
  })
  const month = params.from.slice(0, 7)
  return (
    <ReportList list={list}>
      {(rows) =>
        isWide ? (
          <RecapTable rows={rows} context={context} month={month} />
        ) : (
          <RecapCards rows={rows} context={context} month={month} />
        )
      }
    </ReportList>
  )
}

/** "2 hari" over "25 mnt", or "—" for none. */
function useDaysMinutes() {
  const { t } = useTranslation('attendance')
  return (days: number, minutes: number) =>
    days === 0 ? (
      '—'
    ) : (
      <>
        <span className="block">{t('reports.recap.days', { count: days })}</span>
        <span className="block text-xs text-muted-foreground">
          {t('reports.recap.minutes', { minutes })}
        </span>
      </>
    )
}

function FlaggedBadges({ row }: { row: AttendanceRecapRow }) {
  const { t } = useTranslation('attendance')
  const { outsideLocation, offline, lowAccuracy } = row.flaggedEvents
  if (outsideLocation + offline + lowAccuracy === 0) return null
  return (
    <div className="flex flex-wrap gap-1.5">
      {outsideLocation > 0 && (
        <StatusBadge status="warning">
          {t('reports.recap.flaggedOutside', { count: outsideLocation })}
        </StatusBadge>
      )}
      {offline > 0 && (
        <StatusBadge status="info">
          {t('reports.recap.flaggedOffline', { count: offline })}
        </StatusBadge>
      )}
      {lowAccuracy > 0 && (
        <StatusBadge status="warning">
          {t('reports.recap.flaggedLowAccuracy', { count: lowAccuracy })}
        </StatusBadge>
      )}
    </div>
  )
}

/** The flagged events as small icons with counts, named for screen readers (the table). */
function FlaggedCounts({ row }: { row: AttendanceRecapRow }) {
  const { t } = useTranslation('attendance')
  const { outsideLocation, offline, lowAccuracy } = row.flaggedEvents
  const counts = [
    {
      id: 'outside',
      icon: MapPinOffIcon,
      count: outsideLocation,
      label: t('reports.recap.flaggedOutside', { count: outsideLocation }),
    },
    {
      id: 'offline',
      icon: WifiOffIcon,
      count: offline,
      label: t('reports.recap.flaggedOffline', { count: offline }),
    },
    {
      id: 'lowAccuracy',
      icon: CrosshairIcon,
      count: lowAccuracy,
      label: t('reports.recap.flaggedLowAccuracy', { count: lowAccuracy }),
    },
  ].filter((entry) => entry.count > 0)
  if (counts.length === 0) return '—'
  return (
    <span className="inline-flex flex-wrap gap-x-2.5 gap-y-1 text-warning">
      {counts.map(({ id, icon: Icon, count, label }) => (
        <span key={id} title={label} className="inline-flex items-center gap-1 tabular-nums">
          <Icon className="size-4" aria-hidden="true" />
          <span aria-hidden="true">{count}</span>
          <span className="sr-only">{label}</span>
        </span>
      ))}
    </span>
  )
}

interface RecapRowsProps {
  rows: AttendanceRecapRow[]
  context: ViewContext
  month: string
}

function RecapCards({ rows, context, month }: RecapRowsProps) {
  const { t } = useTranslation('attendance')
  const hours = useHoursMinutes()
  const daysMinutes = useDaysMinutes()
  return (
    <ul aria-label={t('reports.lists.recap')} className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {rows.map((row) => {
        const stats = [
          {
            id: 'present',
            value: t('reports.recap.presentOf', {
              present: row.presentDays,
              expected: row.expectedDays,
            }),
          },
          { id: 'late', value: daysMinutes(row.lateDays, row.lateMinutes) },
          { id: 'earlyOut', value: daysMinutes(row.earlyOutDays, row.earlyOutMinutes) },
          { id: 'absent', value: t('reports.recap.days', { count: row.absentDays }) },
          { id: 'incomplete', value: t('reports.recap.days', { count: row.incompleteDays }) },
          { id: 'worked', value: hours(row.workedMinutes) },
          ...(row.shortDays > 0
            ? [{ id: 'short' as const, value: daysMinutes(row.shortDays, row.shortMinutes) }]
            : []),
          ...(row.holidayDays > 0
            ? [
                {
                  id: 'holiday' as const,
                  value: t('reports.recap.days', { count: row.holidayDays }),
                },
              ]
            : []),
          ...(row.onLeaveDays > 0
            ? [
                {
                  id: 'onLeave' as const,
                  value: t('reports.recap.days', { count: row.onLeaveDays }),
                },
              ]
            : []),
          ...(row.correctedDays > 0
            ? [
                {
                  id: 'corrected' as const,
                  value: t('reports.recap.days', { count: row.correctedDays }),
                },
              ]
            : []),
        ] as const
        return (
          <li
            key={row.employee.employeeId}
            className="grid min-w-0 content-start gap-3 rounded-xl border bg-card p-4"
          >
            <div className="grid min-w-0">
              <PersonName
                employee={row.employee}
                context={context}
                month={month}
                className="truncate"
              />
              <span className="truncate text-sm text-muted-foreground">
                {employeeLine(row.employee)}
              </span>
            </div>
            <dl className="grid grid-cols-3 gap-x-3 gap-y-2">
              {stats.map((stat) => (
                <div key={stat.id} className="grid min-w-0 content-start gap-0.5">
                  <dt className="text-xs text-muted-foreground">{t(`reports.recap.${stat.id}`)}</dt>
                  <dd className="text-sm font-medium tabular-nums">{stat.value}</dd>
                </div>
              ))}
            </dl>
            <FlaggedBadges row={row} />
          </li>
        )
      })}
    </ul>
  )
}

function RecapTable({ rows, context, month }: RecapRowsProps) {
  const { t, i18n } = useTranslation('attendance')
  const numbers = new Intl.NumberFormat(formatLocale(i18n.resolvedLanguage ?? 'id'))
  const hours = useHoursMinutes()
  const daysMinutes = useDaysMinutes()
  /** Absent, expected and leave days come in steps of 0.5 (ATT-13): "1,5". */
  const count = (value: number) => (value === 0 ? '—' : numbers.format(value))
  return (
    <ReportTable label={t('reports.lists.recap')}>
      <TableHeader className="text-xs">
        <TableRow>
          <TableHead className={cn(headClass, 'w-[18%] px-4')}>
            {t('reports.recap.employee')}
          </TableHead>
          <TableHead className={headClass}>{t('reports.recap.present')}</TableHead>
          <TableHead className={headClass}>{t('reports.recap.late')}</TableHead>
          <TableHead className={headClass}>{t('reports.recap.earlyOut')}</TableHead>
          <TableHead className={headClass}>{t('reports.recap.short')}</TableHead>
          <TableHead className={headClass}>{t('reports.recap.absent')}</TableHead>
          <TableHead className={headClass}>{t('reports.recap.incomplete')}</TableHead>
          <TableHead className={headClass}>{t('reports.recap.holiday')}</TableHead>
          <TableHead className={headClass}>{t('reports.recap.onLeave')}</TableHead>
          <TableHead className={headClass}>{t('reports.recap.corrected')}</TableHead>
          <TableHead className={cn(headClass, 'w-24')}>{t('reports.recap.worked')}</TableHead>
          <TableHead className={cn(headClass, 'w-24 pr-4')}>{t('reports.recap.flagged')}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.employee.employeeId} className="align-top">
            <TableCell className="px-4 whitespace-normal">
              <div className="grid min-w-0">
                <PersonName
                  employee={row.employee}
                  context={context}
                  month={month}
                  className="break-words"
                />
                <span className="truncate text-xs text-muted-foreground">
                  {employeeLine(row.employee)}
                </span>
              </div>
            </TableCell>
            <TableCell className="whitespace-normal tabular-nums">
              {t('reports.recap.presentOf', {
                present: row.presentDays,
                expected: row.expectedDays,
              })}
            </TableCell>
            <TableCell className="whitespace-normal tabular-nums">
              {daysMinutes(row.lateDays, row.lateMinutes)}
            </TableCell>
            <TableCell className="whitespace-normal tabular-nums">
              {daysMinutes(row.earlyOutDays, row.earlyOutMinutes)}
            </TableCell>
            <TableCell className="whitespace-normal tabular-nums">
              {daysMinutes(row.shortDays, row.shortMinutes)}
            </TableCell>
            <TableCell className="tabular-nums">{count(row.absentDays)}</TableCell>
            <TableCell className="tabular-nums">{count(row.incompleteDays)}</TableCell>
            <TableCell className="tabular-nums">{count(row.holidayDays)}</TableCell>
            <TableCell className="tabular-nums">{count(row.onLeaveDays)}</TableCell>
            <TableCell className="tabular-nums">{count(row.correctedDays)}</TableCell>
            <TableCell className="tabular-nums">{hours(row.workedMinutes)}</TableCell>
            <TableCell className="pr-4 whitespace-normal">
              <FlaggedCounts row={row} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </ReportTable>
  )
}

/* --------------------------------------------------------------- Harian */

interface DailyViewProps extends ViewContext {
  params: ListAttendanceDailyReportParams
  /** HR may record the missing clock-out of an incomplete day (ATT-11). */
  canRecordOut: boolean
  /** From 1280 px the table has its own "Cuti" column (ATT-13). */
  isWide: boolean
}

/** "Harian": one row per employee and day. */
export function DailyView({ params, canRecordOut, isWide, ...context }: DailyViewProps) {
  const [hrDay, setHrDay] = useState<IncompleteDay>()
  const list = useCursorList({
    queryKey: getListAttendanceDailyReportQueryKey({ ...params, limit: REPORT_PAGE_SIZE }),
    fetchPage: (cursor, signal) =>
      listAttendanceDailyReport({ ...params, limit: REPORT_PAGE_SIZE, cursor }, { signal }),
  })
  const onRecordOut =
    canRecordOut &&
    ((row: AttendanceDailyRow) =>
      setHrDay({
        employeeId: row.employee.employeeId,
        employeeName: row.employee.fullName,
        date: row.date,
        firstInAt: row.firstInAt,
        timezone: row.timezone,
      }))
  return (
    <>
      <ReportList list={list}>
        {(rows) =>
          context.isDesktop ? (
            <DailyTable
              rows={rows}
              context={context}
              onRecordOut={onRecordOut || undefined}
              leaveColumn={isWide}
            />
          ) : (
            <DailyCards rows={rows} context={context} onRecordOut={onRecordOut || undefined} />
          )
        }
      </ReportList>
      <HrClockOutSheet day={hrDay} onClose={() => setHrDay(undefined)} />
    </>
  )
}

/** "Masuk 07.58" and "Pulang 17.05" with their places. */
function useTimeAndPlace() {
  const { t, i18n } = useTranslation('attendance')
  const language = i18n.resolvedLanguage ?? 'id'
  return (at: string | null, place: AttendanceReportPlace | null, timezone: string) => ({
    time: at ? formatTime(at, language, timezone) : undefined,
    place: place ? placeWords(t, place, language) : undefined,
  })
}

interface DailyRowsProps {
  rows: AttendanceDailyRow[]
  context: ViewContext
  onRecordOut: ((row: AttendanceDailyRow) => void) | undefined
}

interface DailyTableProps extends DailyRowsProps {
  /** The leave in its own column; otherwise under the status. */
  leaveColumn: boolean
}

/**
 * HR's actions on a day (`attendance.event.manage`): "Catat absen pulang" for an incomplete day
 * (ATT-11) and "Koreksi absensi" (ATT-12).
 */
function RecordOutButton({
  row,
  onRecordOut,
  code,
}: {
  row: AttendanceDailyRow
  onRecordOut: ((row: AttendanceDailyRow) => void) | undefined
  code: string
}) {
  const { t } = useTranslation('attendance')
  if (!onRecordOut) return null
  return (
    <div className="flex flex-wrap gap-2">
      {row.status === 'incomplete' && (
        <Button type="button" variant="outline" size="sm" onClick={() => onRecordOut(row)}>
          <ClipboardPenIcon aria-hidden="true" />
          {t('hrClockOut.open')}
        </Button>
      )}
      <Button variant="outline" size="sm" asChild>
        <Link
          to="/$company/attendance/corrections/new"
          params={{ company: code }}
          search={{ employeeId: row.employee.employeeId, date: row.date }}
        >
          <FilePenLineIcon aria-hidden="true" />
          {t('days.correction.hrOpen')}
        </Link>
      </Button>
    </div>
  )
}

function DailyCards({ rows, context, onRecordOut }: DailyRowsProps) {
  const { t, i18n } = useTranslation('attendance')
  const language = i18n.resolvedLanguage ?? 'id'
  const hours = useHoursMinutes()
  const timeAndPlace = useTimeAndPlace()
  return (
    <ul aria-label={t('reports.lists.daily')} className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {rows.map((row) => {
        const first = timeAndPlace(row.firstInAt, row.firstInPlace, row.timezone)
        const last = timeAndPlace(row.lastOutAt, row.lastOutPlace, row.timezone)
        return (
          <li
            key={`${row.employee.employeeId}:${row.date}`}
            className="grid min-w-0 content-start gap-2 rounded-xl border bg-card p-4"
          >
            <div className="flex min-w-0 items-start justify-between gap-2">
              <div className="grid min-w-0">
                <PersonName
                  employee={row.employee}
                  context={context}
                  month={row.date.slice(0, 7)}
                  day={row.date}
                  className="truncate"
                />
                <span className="text-sm text-muted-foreground">
                  {formatLongDay(row.date, language)}
                </span>
              </div>
              <DayStatusBadge status={row.status} />
            </div>
            <DayLeaveLine leave={row.leave} />
            {row.schedule?.day.working && (
              <p className="text-sm text-muted-foreground">
                {t('reports.daily.schedule')}: {dayTimes(t, row.schedule.day)}
              </p>
            )}
            {first.time && (
              <p className="text-sm break-words">
                <span className="font-medium tabular-nums">
                  {t('reports.daily.inAt', { time: first.time })}
                </span>
                {first.place && <span className="text-muted-foreground"> · {first.place}</span>}
              </p>
            )}
            {last.time && (
              <p className="text-sm break-words">
                <span className="font-medium tabular-nums">
                  {t('reports.daily.outAt', { time: last.time })}
                </span>
                {last.place && <span className="text-muted-foreground"> · {last.place}</span>}
              </p>
            )}
            {row.workedMinutes > 0 && (
              <p className="text-sm text-muted-foreground tabular-nums">
                {t('reports.daily.workedValue', { value: hours(row.workedMinutes) })}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-1.5">
              <HalfLeaveBadge leave={row.leave} />
              <DayTimingBadges day={row} />
              <DayFlagIcons flags={row.flags} />
            </div>
            <RecordOutButton row={row} onRecordOut={onRecordOut} code={context.code} />
          </li>
        )
      })}
    </ul>
  )
}

function DailyTable({ rows, context, onRecordOut, leaveColumn }: DailyTableProps) {
  const { t, i18n } = useTranslation('attendance')
  const language = i18n.resolvedLanguage ?? 'id'
  const hours = useHoursMinutes()
  const timeAndPlace = useTimeAndPlace()
  return (
    <ReportTable label={t('reports.lists.daily')}>
      <TableHeader>
        <TableRow>
          <TableHead className={cn(headClass, 'w-28 px-4')}>{t('reports.daily.date')}</TableHead>
          <TableHead className={headClass}>{t('reports.daily.employee')}</TableHead>
          <TableHead className={cn(headClass, 'w-36')}>{t('reports.daily.status')}</TableHead>
          {leaveColumn && (
            <TableHead className={cn(headClass, 'w-36')}>{t('reports.daily.leave')}</TableHead>
          )}
          <TableHead className={headClass}>
            {t('reports.daily.in')} – {t('reports.daily.out')}
          </TableHead>
          <TableHead className={cn(headClass, 'w-24')}>{t('reports.daily.worked')}</TableHead>
          <TableHead className={cn(headClass, 'w-44 pr-4')}>{t('reports.daily.marks')}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => {
          const first = timeAndPlace(row.firstInAt, row.firstInPlace, row.timezone)
          const last = timeAndPlace(row.lastOutAt, row.lastOutPlace, row.timezone)
          return (
            <TableRow key={`${row.employee.employeeId}:${row.date}`} className="align-top">
              <TableCell className="px-4 whitespace-normal">
                <span className="block tabular-nums">{formatDay(row.date, language)}</span>
                {row.schedule?.day.working && (
                  <span className="block text-xs text-muted-foreground">
                    {dayTimes(t, row.schedule.day)}
                  </span>
                )}
              </TableCell>
              <TableCell className="whitespace-normal">
                <div className="grid min-w-0">
                  <PersonName
                    employee={row.employee}
                    context={context}
                    month={row.date.slice(0, 7)}
                    day={row.date}
                    className="break-words"
                  />
                  <span className="truncate text-xs text-muted-foreground">
                    {row.employee.employeeNo}
                  </span>
                </div>
              </TableCell>
              <TableCell className="whitespace-normal">
                <div className="flex flex-wrap gap-1.5">
                  <DayStatusBadge status={row.status} />
                  <HalfLeaveBadge leave={row.leave} />
                  <DayTimingBadges day={row} />
                </div>
                {!leaveColumn && <DayLeaveLine leave={row.leave} className="mt-1 text-xs" />}
              </TableCell>
              {leaveColumn && (
                <TableCell className="whitespace-normal">
                  {row.leave ? <DayLeaveLine leave={row.leave} className="text-xs" /> : '—'}
                </TableCell>
              )}
              <TableCell className="whitespace-normal">
                <span className="block tabular-nums">
                  {first.time || last.time ? `${first.time ?? ''} – ${last.time ?? ''}` : '—'}
                </span>
                {[first.place, last.place].filter(Boolean).map((place, index) => (
                  <span
                    // biome-ignore lint/suspicious/noArrayIndexKey: two fixed slots, in then out
                    key={index}
                    className="block text-xs break-words text-muted-foreground"
                  >
                    {place}
                  </span>
                ))}
              </TableCell>
              <TableCell className="whitespace-normal tabular-nums">
                {row.workedMinutes > 0 ? hours(row.workedMinutes) : '—'}
              </TableCell>
              <TableCell className="pr-4 whitespace-normal">
                <div className="grid gap-2">
                  <DayFlagIcons flags={row.flags} />
                  <RecordOutButton row={row} onRecordOut={onRecordOut} code={context.code} />
                </div>
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </ReportTable>
  )
}

/* ------------------------------------------------------------- Kejadian */

interface EventsViewProps extends ViewContext {
  params: ListAttendanceEventsReportParams
}

/** "Kejadian": one row per clock event. */
export function EventsView({ params, ...context }: EventsViewProps) {
  const list = useCursorList({
    queryKey: getListAttendanceEventsReportQueryKey({ ...params, limit: REPORT_PAGE_SIZE }),
    fetchPage: (cursor, signal) =>
      listAttendanceEventsReport({ ...params, limit: REPORT_PAGE_SIZE, cursor }, { signal }),
  })
  return (
    <ReportList list={list}>
      {(rows) =>
        context.isDesktop ? (
          <EventsTable rows={rows} context={context} />
        ) : (
          <EventsCards rows={rows} context={context} />
        )
      }
    </ReportList>
  )
}

/** An event's place, accuracy and coordinates in words. */
function useEventPlace() {
  const { t, i18n } = useTranslation('attendance')
  const language = i18n.resolvedLanguage ?? 'id'
  return (row: AttendanceEventRow) => {
    if (row.source === 'hr') return { place: undefined, detail: undefined }
    // ATT-12: a corrected event has no place.
    if (row.source === 'correction') return { place: t('event.place'), detail: undefined }
    const place =
      row.nearestLocation || row.latitude !== null
        ? placeWords(t, row, language)
        : t('clock.place.none')
    const detail = row.anonymized
      ? t('reports.events.anonymized')
      : [
          row.accuracyM !== null && t('reports.events.accuracy', { meters: row.accuracyM }),
          row.latitude !== null &&
            row.longitude !== null &&
            formatCoordinates(row.latitude, row.longitude, language),
        ]
          .filter(Boolean)
          .join(' · ') || undefined
    return { place, detail }
  }
}

function EventBadges({ row }: { row: AttendanceEventRow }) {
  const { t } = useTranslation('attendance')
  const badges = [
    ...(row.voided
      ? [{ id: 'voided', status: 'neutral' as const, label: t('reports.events.voided') }]
      : []),
    ...(row.source === 'offline'
      ? [{ id: 'source', status: 'info' as const, label: t('reports.sources.offline') }]
      : []),
    ...row.flags.map((flag) => ({ id: flag, status: flagStatus[flag], label: t(`flags.${flag}`) })),
  ]
  if (badges.length === 0) return null
  return (
    <div className="flex flex-wrap gap-1.5">
      {badges.map((badge) => (
        <StatusBadge key={badge.id} status={badge.status}>
          {badge.label}
        </StatusBadge>
      ))}
    </div>
  )
}

interface EventRowsProps {
  rows: AttendanceEventRow[]
  context: ViewContext
}

function EventsCards({ rows, context }: EventRowsProps) {
  const { t, i18n } = useTranslation('attendance')
  const language = i18n.resolvedLanguage ?? 'id'
  const eventPlace = useEventPlace()
  return (
    <ul aria-label={t('reports.lists.events')} className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {rows.map((row) => {
        const { place, detail } = eventPlace(row)
        return (
          <li
            key={row.id}
            className="grid min-w-0 content-start gap-1.5 rounded-xl border bg-card p-4"
          >
            <p
              className={cn(
                'text-sm font-medium',
                row.voided && 'text-muted-foreground line-through',
              )}
            >
              <span className="tabular-nums">
                {formatTime(row.occurredAt, language, row.timezone)}
              </span>{' '}
              · {t(`kinds.${row.kind}`)} · {formatDay(row.date, language)}
            </p>
            <div className="grid min-w-0">
              <PersonName
                employee={row.employee}
                context={context}
                month={row.date.slice(0, 7)}
                day={row.date}
                className="truncate"
              />
              <span className="truncate text-sm text-muted-foreground">
                {row.employee.employeeNo}
              </span>
            </div>
            {place && <p className="text-sm break-words text-muted-foreground">{place}</p>}
            {detail && <p className="text-xs text-muted-foreground tabular-nums">{detail}</p>}
            <EventBadges row={row} />
            {row.note && (
              <p className="text-sm break-words">
                {row.source === 'hr'
                  ? t('today.hrReason', { reason: row.note })
                  : t('reports.events.note', { note: row.note })}
              </p>
            )}
            {row.device?.label && (
              <p className="text-xs text-muted-foreground">
                {t('reports.events.device', { label: row.device.label })}
              </p>
            )}
          </li>
        )
      })}
    </ul>
  )
}

function EventsTable({ rows, context }: EventRowsProps) {
  const { t, i18n } = useTranslation('attendance')
  const language = i18n.resolvedLanguage ?? 'id'
  const eventPlace = useEventPlace()
  return (
    <ReportTable label={t('reports.lists.events')}>
      <TableHeader>
        <TableRow>
          <TableHead className={cn(headClass, 'w-28 px-4')}>{t('reports.events.time')}</TableHead>
          <TableHead className={headClass}>{t('reports.events.employee')}</TableHead>
          <TableHead className={cn(headClass, 'w-24')}>{t('reports.events.kind')}</TableHead>
          <TableHead className={headClass}>{t('reports.events.place')}</TableHead>
          <TableHead className={cn(headClass, 'w-[24%] pr-4')}>
            {t('reports.events.details')}
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => {
          const { place, detail } = eventPlace(row)
          return (
            <TableRow key={row.id} className="align-top">
              <TableCell className="px-4 whitespace-normal">
                <span
                  className={cn(
                    'block font-medium tabular-nums',
                    row.voided && 'text-muted-foreground line-through',
                  )}
                >
                  {formatTime(row.occurredAt, language, row.timezone)}
                </span>
                <span className="block text-xs text-muted-foreground tabular-nums">
                  {formatDay(row.date, language)}
                </span>
              </TableCell>
              <TableCell className="whitespace-normal">
                <div className="grid min-w-0">
                  <PersonName
                    employee={row.employee}
                    context={context}
                    month={row.date.slice(0, 7)}
                    day={row.date}
                    className="break-words"
                  />
                  <span className="truncate text-xs text-muted-foreground">
                    {row.employee.employeeNo}
                  </span>
                </div>
              </TableCell>
              <TableCell className="whitespace-normal">{t(`kinds.${row.kind}`)}</TableCell>
              <TableCell className="whitespace-normal">
                {place && <span className="block break-words">{place}</span>}
                {detail && (
                  <span className="block text-xs text-muted-foreground tabular-nums">{detail}</span>
                )}
              </TableCell>
              <TableCell className="pr-4 whitespace-normal">
                <div className="grid gap-1.5">
                  <EventBadges row={row} />
                  {row.note && (
                    <span className="text-sm break-words">
                      {row.source === 'hr'
                        ? t('today.hrReason', { reason: row.note })
                        : t('reports.events.note', { note: row.note })}
                    </span>
                  )}
                  {row.device?.label && (
                    <span className="text-xs text-muted-foreground">
                      {t('reports.events.device', { label: row.device.label })}
                    </span>
                  )}
                </div>
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </ReportTable>
  )
}
