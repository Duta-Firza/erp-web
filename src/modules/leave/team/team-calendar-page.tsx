import { keepPreviousData } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useListDepartments } from '@/api/generated/endpoints/departments/departments'
import { useGetLeaveCalendar } from '@/api/generated/endpoints/leave/leave'
import { useGetMyTeam } from '@/api/generated/endpoints/me/me'
import type { GetLeaveCalendarParams, LeaveCalendarScope } from '@/api/generated/model'
import { useActiveCompany } from '@/app/navigation'
import { Avatar } from '@/components/avatar'
import { EmptyState } from '@/components/empty-state'
import { FormField } from '@/components/form-field'
import { MonthSwitcher } from '@/components/month-switcher'
import { NoAccessState, QueryStates } from '@/components/query-states'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { SegmentedControl } from '@/components/segmented-control'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatDayRange, formatLocale } from '@/lib/format'
import { mediaQueries } from '@/lib/media'
import { useMediaQuery } from '@/lib/use-media-query'
import { cn } from '@/lib/utils'
import { formatLongDay, formatMonth } from '@/modules/attendance/dates'
import { useCan } from '@/modules/iam/permissions'
import { buildTree, flattenTree } from '@/modules/org/departments/tree'
import { todayIn, useCompanyTimezone } from '@/modules/people/dates'
import { LeaveColorDot, leaveColorValue } from '../leave-parts'
import {
  type CalendarEntry,
  entriesByDate,
  holidaysByDate,
  monthGridDates,
  shiftWeeks,
  weekDates,
  weekRows,
} from './calendar-model'

/** `/$company/leave/team`: the view, the anchor day and the filters. */
export interface TeamLeaveSearch {
  /** The week when missing. */
  view?: 'month'
  /** A day of the week or month shown, and the selected day; today when missing. */
  date?: string
  scope?: LeaveCalendarScope
  departmentId?: string
  leaveTypeId?: string
  /** "Tampilkan yang menunggu" is on unless `hide`. */
  pending?: 'hide'
}

interface TeamCalendarPageProps {
  search: TeamLeaveSearch
  onSearchChange: (search: TeamLeaveSearch) => void
}

/** Whether "Tim" applies (LEV-07): the user has reports, or reads every leave record. */
export function useShowsLeaveTeam(): boolean {
  const company = useActiveCompany()
  const can = useCan()
  const team = useGetMyTeam(
    { include: 'direct' },
    { query: { enabled: Boolean(company), retry: false } },
  )
  const readsCompany = Boolean(company && can('leave.record.read', company.id))
  return readsCompany || (team.data?.data.length ?? 0) > 0
}

function useWeekdayFormat() {
  const { i18n } = useTranslation()
  const locale = formatLocale(i18n.resolvedLanguage ?? 'id')
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' })
  return (date: string) => weekday.format(new Date(`${date}T00:00:00Z`))
}

/** "½ pagi" or "½ siang" for half a day, and "Menunggu" for a pending request. */
function EntryBadges({ entry }: { entry: CalendarEntry }) {
  const { t } = useTranslation('leave')
  return (
    <>
      {entry.portion !== 'full' && (
        <StatusBadge status="info">{t(`team.portions.${entry.portion}`)}</StatusBadge>
      )}
      {entry.status === 'pending' && (
        <StatusBadge status="warning">{t('team.pending')}</StatusBadge>
      )}
    </>
  )
}

/** The people off on one day, as cards; a tap opens the entry. */
function DayPeople({
  date,
  entries,
  holiday,
  onOpen,
}: {
  date: string
  entries: readonly CalendarEntry[]
  holiday: string | undefined
  onOpen: (entry: CalendarEntry, date: string) => void
}) {
  const { t, i18n } = useTranslation('leave')
  const language = i18n.resolvedLanguage ?? 'id'
  const title = t('team.peopleOff', { date: formatLongDay(date, language) })
  return (
    <section aria-label={title} className="grid min-w-0 gap-2">
      <h2 className="text-sm font-semibold">{title}</h2>
      {holiday && (
        <p className="text-sm text-muted-foreground">{t('team.holiday', { name: holiday })}</p>
      )}
      {entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('team.nobody')}</p>
      ) : (
        <ul className="grid gap-2 md:grid-cols-2">
          {entries.map((entry) => (
            <li key={`${entry.requestId}:${entry.employee.id}`} className="min-w-0">
              <button
                type="button"
                onClick={() => onOpen(entry, date)}
                className={cn(
                  'flex min-h-14 w-full min-w-0 items-start gap-3 rounded-xl border bg-card p-3 text-left transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                  entry.status === 'pending' && 'border-dashed border-warning',
                )}
              >
                <Avatar
                  name={entry.employee.fullName}
                  src={entry.employee.avatarUrl}
                  size="sm"
                  decorative
                />
                <span className="grid min-w-0 flex-1 gap-1">
                  <span className="truncate text-sm font-medium">{entry.employee.fullName}</span>
                  {entry.employee.positionTitle && (
                    <span className="truncate text-sm text-muted-foreground">
                      {entry.employee.positionTitle}
                    </span>
                  )}
                  <span className="flex min-w-0 flex-wrap items-center gap-1.5 text-sm">
                    <LeaveColorDot color={entry.leaveType.color} />
                    <span className="min-w-0 truncate">{entry.leaveType.name}</span>
                    <EntryBadges entry={entry} />
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/**
 * "Cuti · Tim" (`/$company/leave/team`, LEV-07): who in the team, or the company for HR, is off
 * each day. The week (default, Monday first) is a strip of day chips with the selected day's people
 * on phones, and a grid of people by day from 768 px; the month is a grid with counts and avatars.
 * Pending requests show with a dashed outline and "Menunggu" unless hidden.
 */
export function TeamCalendarPage({ search, onSearchChange }: TeamCalendarPageProps) {
  const { t, i18n } = useTranslation('leave')
  const language = i18n.resolvedLanguage ?? 'id'
  const company = useActiveCompany()
  const can = useCan()
  const isTablet = useMediaQuery(mediaQueries.md)
  const today = todayIn(useCompanyTimezone())
  const pendingId = useId()
  const readsCompany = Boolean(company && can('leave.record.read', company.id))
  const team = useGetMyTeam(
    { include: 'direct' },
    { query: { enabled: Boolean(company), retry: false } },
  )
  const manages = (team.data?.data.length ?? 0) > 0
  const departments = useListDepartments({}, { query: { enabled: readsCompany } })
  const departmentOptions = flattenTree(buildTree(departments.data?.data ?? []))
  const [open, setOpen] = useState<{ entry: CalendarEntry; date: string }>()

  const view = search.view ?? 'week'
  const anchor = search.date ?? today
  const scope: LeaveCalendarScope = search.scope ?? (readsCompany ? 'company' : 'direct')
  const dates = view === 'week' ? weekDates(anchor) : monthGridDates(anchor.slice(0, 7))
  const params: GetLeaveCalendarParams = {
    from: dates[0] ?? anchor,
    to: dates[dates.length - 1] ?? anchor,
    scope,
    ...(scope === 'company' && search.departmentId && { departmentId: search.departmentId }),
    ...(search.leaveTypeId && { leaveTypeId: search.leaveTypeId }),
    includePending: search.pending === 'hide' ? 'false' : 'true',
  }
  const decided = team.isSuccess || team.isError
  const allowed = readsCompany || manages
  const calendar = useGetLeaveCalendar(params, {
    query: { enabled: allowed, placeholderData: keepPreviousData },
  })
  const byDate = entriesByDate(calendar.data)
  const holidays = holidaysByDate(calendar.data)
  const weekday = useWeekdayFormat()

  if (decided && !allowed) return <NoAccessState description={t('team.noAccess')} />

  const scopeOptions: { value: LeaveCalendarScope; label: string }[] = [
    ...(readsCompany ? [{ value: 'company' as const, label: t('team.scopes.company') }] : []),
    ...(manages
      ? [
          { value: 'direct' as const, label: t('team.scopes.direct') },
          { value: 'all' as const, label: t('team.scopes.all') },
        ]
      : []),
  ]
  const typeOptions = new Map<string, string>()
  for (const day of calendar.data?.days ?? []) {
    for (const entry of day.entries) typeOptions.set(entry.leaveType.id, entry.leaveType.name)
  }
  const selected = search.date && dates.includes(search.date) ? search.date : undefined
  const selectedDay = selected ?? (dates.includes(today) ? today : dates[0])
  const set = (changes: Partial<TeamLeaveSearch>) => onSearchChange({ ...search, ...changes })

  const switcher =
    view === 'week' ? (
      // biome-ignore lint/a11y/useSemanticElements: a group of controls, not a form fieldset.
      <div role="group" aria-label={t('team.week')} className="flex flex-wrap items-center gap-1">
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={() => set({ date: shiftWeeks(anchor, -1) })}
        >
          <ChevronLeftIcon aria-hidden="true" />
          <span className="sr-only">{t('team.previousWeek')}</span>
        </Button>
        <output aria-live="polite" className="min-w-36 text-center text-base font-semibold">
          {formatDayRange(dates[0] ?? anchor, dates[6] ?? anchor, language)}
        </output>
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={() => set({ date: shiftWeeks(anchor, 1) })}
        >
          <ChevronRightIcon aria-hidden="true" />
          <span className="sr-only">{t('team.nextWeek')}</span>
        </Button>
        {!dates.includes(today) && (
          <Button type="button" variant="ghost" onClick={() => set({ date: undefined })}>
            {t('team.thisWeek')}
          </Button>
        )}
      </div>
    ) : (
      <MonthSwitcher
        label={t('team.monthLabel', { month: formatMonth(anchor.slice(0, 7), language) })}
        month={anchor.slice(0, 7)}
        onMonthChange={(month) => set({ date: `${month}-01` })}
      />
    )

  return (
    <div className="grid min-w-0 gap-5">
      <div className="grid min-w-0 gap-3 lg:flex lg:flex-wrap lg:items-center lg:justify-between">
        <SegmentedControl
          label={t('team.view')}
          value={view}
          options={[
            { value: 'week', label: t('team.week') },
            { value: 'month', label: t('team.month') },
          ]}
          onValueChange={(next) => set({ view: next === 'month' ? 'month' : undefined })}
        />
        {switcher}
      </div>
      <div className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
        {scopeOptions.length > 1 && (
          <FormField label={t('team.scope')}>
            <NativeSelect
              className="w-full"
              value={scope}
              onChange={(event) =>
                set({ scope: event.target.value as LeaveCalendarScope, departmentId: undefined })
              }
            >
              {scopeOptions.map((option) => (
                <NativeSelectOption key={option.value} value={option.value}>
                  {option.label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </FormField>
        )}
        {scope === 'company' && readsCompany && (
          <FormField label={t('team.department')}>
            <NativeSelect
              className="w-full"
              value={search.departmentId ?? ''}
              onChange={(event) => set({ departmentId: event.target.value || undefined })}
            >
              <NativeSelectOption value="">{t('team.allDepartments')}</NativeSelectOption>
              {departmentOptions.map(({ item, depth }) => (
                <NativeSelectOption key={item.id} value={item.id}>
                  {`${' '.repeat(Math.min(depth, 4) * 2)}${item.name}`}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </FormField>
        )}
        <FormField label={t('team.type')}>
          <NativeSelect
            className="w-full"
            value={search.leaveTypeId ?? ''}
            onChange={(event) => set({ leaveTypeId: event.target.value || undefined })}
          >
            <NativeSelectOption value="">{t('team.allTypes')}</NativeSelectOption>
            {[...typeOptions].map(([id, name]) => (
              <NativeSelectOption key={id} value={id}>
                {name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FormField>
        <div className="flex min-h-11 items-center justify-between gap-3 sm:justify-start">
          <label htmlFor={pendingId} className="text-sm font-medium">
            {t('team.includePending')}
          </label>
          <Switch
            id={pendingId}
            checked={search.pending !== 'hide'}
            onCheckedChange={(checked) => set({ pending: checked ? undefined : 'hide' })}
          />
        </div>
      </div>

      <QueryStates
        query={calendar}
        loading={<Skeleton className="h-56 w-full rounded-xl" aria-busy="true" />}
      >
        {calendar.data && (
          <>
            {view === 'week' ? (
              isTablet ? (
                <WeekGrid
                  filtered={Boolean(params.departmentId || params.leaveTypeId)}
                  dates={dates}
                  rows={weekRows(calendar.data, dates)}
                  holidays={holidays}
                  today={today}
                  weekday={weekday}
                  onOpen={(entry, date) => setOpen({ entry, date })}
                />
              ) : (
                <DayStrip
                  dates={dates}
                  byDate={byDate}
                  holidays={holidays}
                  selected={selectedDay}
                  today={today}
                  weekday={weekday}
                  onSelect={(date) => set({ date })}
                />
              )
            ) : (
              <MonthGrid
                month={anchor.slice(0, 7)}
                dates={dates}
                byDate={byDate}
                holidays={holidays}
                selected={selectedDay}
                today={today}
                weekday={weekday}
                onSelect={(date) => set({ date })}
              />
            )}
            {(view === 'month' || !isTablet) && selectedDay && (
              <DayPeople
                date={selectedDay}
                entries={byDate.get(selectedDay) ?? []}
                holiday={holidays.get(selectedDay)}
                onOpen={(entry, date) => setOpen({ entry, date })}
              />
            )}
          </>
        )}
      </QueryStates>

      <EntrySheet open={open} onClose={() => setOpen(undefined)} />
    </div>
  )
}

interface DayStripProps {
  dates: readonly string[]
  byDate: Map<string, CalendarEntry[]>
  holidays: Map<string, string>
  selected: string | undefined
  today: string
  weekday: (date: string) => string
  onSelect: (date: string) => void
}

/** Phones: the week as seven day chips (44 px) with the number of people off. */
function DayStrip({ dates, byDate, holidays, selected, today, weekday, onSelect }: DayStripProps) {
  const { t, i18n } = useTranslation('leave')
  const language = i18n.resolvedLanguage ?? 'id'
  return (
    <ul aria-label={t('team.days')} className="grid grid-cols-7 gap-1">
      {dates.map((date) => {
        const count = byDate.get(date)?.length ?? 0
        return (
          <li key={date} className="min-w-0">
            <button
              type="button"
              aria-pressed={selected === date}
              onClick={() => onSelect(date)}
              className={cn(
                'flex min-h-16 w-full min-w-0 flex-col items-center gap-0.5 rounded-lg border px-0.5 py-1.5 text-xs transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring',
                selected === date ? 'border-primary bg-primary/10' : 'border-transparent',
                date === today && selected !== date && 'border-primary/50',
              )}
            >
              <span aria-hidden="true" className="text-muted-foreground">
                {weekday(date)}
              </span>
              <span aria-hidden="true" className="text-sm font-semibold tabular-nums">
                {Number(date.slice(8))}
              </span>
              <span
                aria-hidden="true"
                className={cn(
                  'min-w-5 rounded-full px-1 text-center font-medium tabular-nums',
                  count > 0 ? 'bg-primary text-primary-foreground' : 'text-muted-foreground',
                  holidays.has(date) && count === 0 && 'text-info',
                )}
              >
                {count > 0 ? count : holidays.has(date) ? '•' : '–'}
              </span>
              <span className="sr-only">
                {[
                  t('team.dayName', { date: formatLongDay(date, language), count }),
                  holidays.get(date) && t('team.holiday', { name: holidays.get(date) }),
                ]
                  .filter(Boolean)
                  .join(', ')}
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

interface WeekGridProps {
  /** A department or leave type is chosen: an empty week is a filter with no hits. */
  filtered: boolean
  dates: readonly string[]
  rows: ReturnType<typeof weekRows>
  holidays: Map<string, string>
  today: string
  weekday: (date: string) => string
  onOpen: (entry: CalendarEntry, date: string) => void
}

/** From 768 px: one row per person off this week, seven day columns with coloured bars. */
function WeekGrid({ filtered, dates, rows, holidays, today, weekday, onOpen }: WeekGridProps) {
  const { t, i18n } = useTranslation('leave')
  const language = i18n.resolvedLanguage ?? 'id'
  if (rows.length === 0) {
    return filtered ? (
      <EmptyState
        illustration="search"
        title={t('team.emptyFiltered')}
        description={t('team.emptyFilteredDescription')}
      />
    ) : (
      <EmptyState
        illustration="empty"
        title={t('team.empty')}
        description={t('team.emptyDescription')}
      />
    )
  }
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <Table aria-label={t('team.grid')} className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead className="w-[24%] px-3">{t('team.person')}</TableHead>
            {dates.map((date) => (
              <TableHead
                key={date}
                className={cn(
                  'h-auto px-1 py-2 text-center align-top whitespace-normal',
                  date === today && 'text-primary',
                )}
              >
                <span className="block text-xs">{weekday(date)}</span>
                <span className="block tabular-nums">{Number(date.slice(8))}</span>
                {holidays.get(date) && (
                  <span
                    className="block truncate text-xs font-normal text-info"
                    title={holidays.get(date)}
                  >
                    {holidays.get(date)}
                  </span>
                )}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.employee.id}>
              <TableCell className="px-3 whitespace-normal">
                <div className="flex min-w-0 items-center gap-2">
                  <Avatar
                    name={row.employee.fullName}
                    src={row.employee.avatarUrl}
                    size="xs"
                    decorative
                  />
                  <span className="min-w-0 truncate text-sm font-medium">
                    {row.employee.fullName}
                  </span>
                </div>
              </TableCell>
              {dates.map((date) => {
                const entry = row.days.get(date)
                return (
                  <TableCell key={date} className="px-1 py-2">
                    {entry && (
                      <button
                        type="button"
                        onClick={() => onOpen(entry, date)}
                        className={cn(
                          'flex h-8 w-full min-w-0 items-center justify-center rounded-md border-2 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring',
                          entry.status === 'pending' && 'border-dashed bg-background',
                        )}
                        style={{
                          borderColor: leaveColorValue(entry.leaveType.color),
                          ...(entry.status !== 'pending' && {
                            backgroundColor: `${leaveColorValue(entry.leaveType.color)}33`,
                          }),
                        }}
                      >
                        <span aria-hidden="true">{entry.portion === 'full' ? '' : '½'}</span>
                        <span className="sr-only">
                          {[
                            row.employee.fullName,
                            formatLongDay(date, language),
                            entry.leaveType.name,
                            entry.portion !== 'full' && t(`team.portions.${entry.portion}`),
                            entry.status === 'pending' && t('team.pending'),
                          ]
                            .filter(Boolean)
                            .join(', ')}
                        </span>
                      </button>
                    )}
                  </TableCell>
                )
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

interface MonthGridProps extends Omit<DayStripProps, 'onSelect'> {
  month: string
  onSelect: (date: string) => void
}

/** The month, Monday first: a count badge and up to two avatars per day; a tap lists the day. */
function MonthGrid({
  month,
  dates,
  byDate,
  holidays,
  selected,
  today,
  weekday,
  onSelect,
}: MonthGridProps) {
  const { t, i18n } = useTranslation('leave')
  const language = i18n.resolvedLanguage ?? 'id'
  return (
    <div className="grid gap-1">
      <div aria-hidden="true" className="grid grid-cols-7 gap-1 text-center">
        {dates.slice(0, 7).map((date) => (
          <span key={date} className="text-xs font-medium text-muted-foreground">
            {weekday(date)}
          </span>
        ))}
      </div>
      <ul
        aria-label={t('team.monthLabel', { month: formatMonth(month, language) })}
        className="grid grid-cols-7 gap-1"
      >
        {dates.map((date) => {
          const entries = byDate.get(date) ?? []
          const outside = !date.startsWith(month)
          return (
            <li key={date} className="min-w-0">
              <button
                type="button"
                aria-pressed={selected === date}
                onClick={() => onSelect(date)}
                className={cn(
                  'flex min-h-14 w-full min-w-0 flex-col items-center gap-1 rounded-md border px-0.5 py-1.5 text-sm transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring md:min-h-20 md:items-start md:px-2',
                  selected === date ? 'border-primary bg-primary/10' : 'border-transparent',
                  outside && 'text-muted-foreground',
                  date === today && selected !== date && 'border-primary/50',
                )}
              >
                <span
                  aria-hidden="true"
                  className="flex w-full items-center justify-center gap-1 md:justify-between"
                >
                  <span className="font-medium tabular-nums">{Number(date.slice(8))}</span>
                  {entries.length > 0 && (
                    <span className="min-w-5 rounded-full bg-primary px-1 text-center text-xs font-medium text-primary-foreground tabular-nums">
                      {entries.length}
                    </span>
                  )}
                </span>
                {entries.length > 0 && (
                  <span aria-hidden="true" className="hidden -space-x-1.5 md:flex">
                    {entries.slice(0, 2).map((entry) => (
                      <Avatar
                        key={entry.employee.id}
                        name={entry.employee.fullName}
                        src={entry.employee.avatarUrl}
                        size="xs"
                        decorative
                      />
                    ))}
                    {entries.length > 2 && (
                      <span className="ml-2 text-xs text-muted-foreground">
                        {t('team.more', { count: entries.length - 2 })}
                      </span>
                    )}
                  </span>
                )}
                <span className="sr-only">
                  {[
                    t('team.dayName', {
                      date: formatLongDay(date, language),
                      count: entries.length,
                    }),
                    holidays.get(date) && t('team.holiday', { name: holidays.get(date) }),
                    entries.length > 0 &&
                      entries.map((entry) => entry.employee.fullName).join(', '),
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/**
 * One person's leave on a day: the name, the type, the portion and the status. Whoever may read
 * the request (its approvers, HR: `canOpen`) opens it (LEV-05); others see the summary only,
 * without the reason or the attachment.
 */
function EntrySheet({
  open,
  onClose,
}: {
  open: { entry: CalendarEntry; date: string } | undefined
  onClose: () => void
}) {
  const { t, i18n } = useTranslation('leave')
  const language = i18n.resolvedLanguage ?? 'id'
  const company = useActiveCompany()
  const entry = open?.entry
  return (
    <ResponsiveDialog
      open={open !== undefined}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      title={entry?.employee.fullName ?? t('team.detail')}
      description={entry?.employee.positionTitle ?? undefined}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose}>
            {t('team.close')}
          </Button>
          {entry?.canOpen && (
            <Button asChild>
              <Link
                to="/$company/leave/requests/$requestId"
                params={{ company: company?.code.toLowerCase() ?? '', requestId: entry.requestId }}
              >
                {t('team.openRequest')}
              </Link>
            </Button>
          )}
        </>
      }
    >
      {entry && open && (
        <div className="grid gap-2 text-sm">
          <p className="flex items-center gap-2 font-medium">
            <LeaveColorDot color={entry.leaveType.color} />
            {entry.leaveType.name}
          </p>
          <p className="text-muted-foreground">{formatLongDay(open.date, language)}</p>
          <div className="flex flex-wrap gap-1.5">
            <StatusBadge status={entry.status === 'pending' ? 'warning' : 'success'}>
              {t(`team.status.${entry.status}`)}
            </StatusBadge>
            {entry.portion !== 'full' && (
              <StatusBadge status="info">{t(`team.portions.${entry.portion}`)}</StatusBadge>
            )}
          </div>
        </div>
      )}
    </ResponsiveDialog>
  )
}
