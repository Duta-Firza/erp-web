import { keepPreviousData } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ListIcon, MapIcon, SearchIcon } from 'lucide-react'
import { useEffect, useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useGetTeamAttendance,
  useGetTeamAttendanceMap,
} from '@/api/generated/endpoints/attendance/attendance'
import { useListDepartments } from '@/api/generated/endpoints/departments/departments'
import { useGetMyTeam } from '@/api/generated/endpoints/me/me'
import type {
  AttendanceDayFlag,
  TeamAttendanceCounts,
  TeamAttendanceMap,
  TeamAttendancePerson,
  TeamFilter,
  TeamScope,
} from '@/api/generated/model'
import { useActiveCompany } from '@/app/navigation'
import { Avatar } from '@/components/avatar'
import { DaySwitcher } from '@/components/day-switcher'
import { EmptyState } from '@/components/empty-state'
import { List } from '@/components/list'
import { LocationMap, type MapCircle, type MapMarker } from '@/components/map'
import { NoAccessState, type QueryLike, QueryStates } from '@/components/query-states'
import { SegmentedControl } from '@/components/segmented-control'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { mediaQueries } from '@/lib/media'
import { refetchOnImageError } from '@/lib/presigned-image'
import { useDebouncedValue } from '@/lib/use-debounced-value'
import { useMediaQuery } from '@/lib/use-media-query'
import { cn } from '@/lib/utils'
import { useCan } from '@/modules/iam/permissions'
import { todayIn } from '@/modules/people/dates'
import { FlagBadges } from '../clock/event-row'
import { formatCoordinates, teamPlace } from '../clock/place'
import { formatTime } from '../dates'
import { DayLeaveLine, DayStatusBadge, DayTimingBadges, HalfLeaveBadge } from '../days/day-parts'

export interface TeamAttendanceSearch {
  /** `YYYY-MM-DD`; today when missing. */
  date?: string
  scope?: TeamScope
  departmentId?: string
  status?: TeamFilter
  q?: string
  /** Phones: the list or the map. */
  view?: 'map'
}

interface TeamAttendancePageProps {
  search: TeamAttendanceSearch
  onSearchChange: (search: TeamAttendanceSearch) => void
}

const filters: readonly TeamFilter[] = [
  'present',
  'late',
  'pending',
  'absent',
  'incomplete',
  'onLeave',
  'off',
]

/** The team view's last search per company in this tab, for "Kembali ke tim" (memory only). */
const lastSearches = new Map<string, TeamAttendanceSearch>()

/** Where "Kembali ke tim" returns to: the same day, scope and filters as before. */
export function lastTeamSearch(company: string): TeamAttendanceSearch {
  return lastSearches.get(company) ?? {}
}

/** Whether the "Tim" sub-tab applies: the user has reports, or may read the company's records. */
export function useShowsTeam(): boolean {
  const company = useActiveCompany()
  const can = useCan()
  const team = useGetMyTeam(
    { include: 'direct' },
    { query: { enabled: Boolean(company), retry: false } },
  )
  const readsCompany = Boolean(company && can('attendance.record.read', company.id))
  return readsCompany || (team.data?.data.length ?? 0) > 0
}

/**
 * "Tim" (ATT-09): who in the team, or the company, is in, late or not clocked in on a day, with
 * count tiles that filter, the people as cards (phones) or a table (desktop), and a map of their
 * latest clock events.
 */
export function TeamAttendancePage({ search, onSearchChange }: TeamAttendancePageProps) {
  const { t, i18n } = useTranslation('attendance')
  const language = i18n.resolvedLanguage ?? 'id'
  const company = useActiveCompany()
  const can = useCan()
  const isTablet = useMediaQuery(mediaQueries.md)
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const searchId = useId()
  const departmentId = useId()
  const [text, setText] = useState(search.q ?? '')
  const debounced = useDebouncedValue(text.trim())
  const readsCompany = Boolean(company && can('attendance.record.read', company.id))
  const team = useGetMyTeam({ include: 'direct' }, { query: { retry: false } })
  const managesPeople = (team.data?.data.length ?? 0) > 0

  useEffect(() => {
    if ((search.q ?? '') !== debounced) onSearchChange({ ...search, q: debounced || undefined })
  }, [debounced, search, onSearchChange])

  useEffect(() => {
    if (company) lastSearches.set(company.id, search)
  }, [company, search])

  const params = {
    date: search.date,
    scope: search.scope,
    departmentId:
      search.scope === 'company' || (!search.scope && !managesPeople)
        ? search.departmentId
        : undefined,
    status: search.status,
    q: search.q,
  }
  const attendance = useGetTeamAttendance(params, { query: { placeholderData: keepPreviousData } })
  const data = attendance.data
  // Today in the timezone the API resolves the team's days and shows their times in.
  const today = data ? todayIn(data.timezone) : undefined
  const scope = data?.scope ?? search.scope
  const showMap = isTablet || search.view === 'map'
  const map = useGetTeamAttendanceMap(
    { date: search.date, scope: search.scope, departmentId: params.departmentId },
    { query: { enabled: showMap && data !== undefined, placeholderData: keepPreviousData } },
  )
  const departments = useListDepartments(undefined, {
    query: { enabled: readsCompany && scope === 'company' },
  })

  if (!company || (!readsCompany && team.data && !managesPeople)) {
    return <NoAccessState description={t('team.noTeam')} />
  }

  const scopes: TeamScope[] = [
    ...(managesPeople ? (['direct', 'all'] as const) : []),
    ...(readsCompany ? (['company'] as const) : []),
  ]
  const code = company.code.toLowerCase()
  const people = data?.people ?? []
  const filtered = Boolean(search.status || search.q || params.departmentId)
  const toggleStatus = (status: TeamFilter) =>
    onSearchChange({ ...search, status: search.status === status ? undefined : status })

  const list = (
    <QueryStates
      query={attendance}
      loading={
        <div className="grid gap-2" aria-busy="true">
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-20 w-full rounded-xl" />
        </div>
      }
    >
      {!data || people.length === 0 ? (
        <EmptyState
          illustration={filtered ? 'search' : 'empty'}
          title={filtered ? t('team.noMatches') : t('team.empty')}
          description={filtered ? t('team.noMatchesDescription') : t('team.emptyDescription')}
        />
      ) : isDesktop ? (
        <TeamTable
          people={people}
          code={code}
          date={data.date}
          timezone={data.timezone}
          onImageError={refetchOnImageError(attendance)}
        />
      ) : (
        <List aria-label={t('team.list')}>
          {people.map((person) => (
            <PersonCard
              key={person.employee.employeeId}
              person={person}
              code={code}
              date={data.date}
              timezone={data.timezone}
              onImageError={refetchOnImageError(attendance)}
            />
          ))}
        </List>
      )}
    </QueryStates>
  )

  const mapView = <TeamMap query={map} language={language} />

  return (
    <div className="grid min-w-0 gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <DaySwitcher
          label={t('team.dateLabel')}
          day={data && (search.date ?? data.date)}
          max={today}
          onDayChange={(date) =>
            onSearchChange({ ...search, date: date === today ? undefined : date })
          }
        />
        {scopes.length > 1 && scope && (
          <SegmentedControl
            label={t('team.scope')}
            value={scope}
            onValueChange={(next) =>
              onSearchChange({ ...search, scope: next, departmentId: undefined, status: undefined })
            }
            options={scopes.map((value) => ({ value, label: t(`team.scopes.${value}`) }))}
          />
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,16rem)] lg:max-w-3xl">
        <div className="grid gap-2">
          <Label htmlFor={searchId}>{t('team.search')}</Label>
          <div className="relative">
            <SearchIcon
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id={searchId}
              type="search"
              inputMode="search"
              autoComplete="off"
              placeholder={t('team.searchPlaceholder')}
              value={text}
              onChange={(event) => setText(event.target.value)}
              className="pl-9 lg:pl-8"
            />
          </div>
        </div>
        {scope === 'company' && (
          <div className="grid gap-2">
            <Label htmlFor={departmentId}>{t('team.department')}</Label>
            <NativeSelect
              id={departmentId}
              value={search.departmentId ?? ''}
              onChange={(event) =>
                onSearchChange({ ...search, departmentId: event.target.value || undefined })
              }
            >
              <NativeSelectOption value="">{t('team.allDepartments')}</NativeSelectOption>
              {(departments.data?.data ?? [])
                .filter((department) => !department.archivedAt)
                .map((department) => (
                  <NativeSelectOption key={department.id} value={department.id}>
                    {department.name}
                  </NativeSelectOption>
                ))}
            </NativeSelect>
          </div>
        )}
      </div>

      {data && <CountTiles counts={data.counts} active={search.status} onToggle={toggleStatus} />}

      {!isTablet && (
        <SegmentedControl
          label={t('team.view')}
          value={search.view ?? 'list'}
          onValueChange={(next) =>
            onSearchChange({ ...search, view: next === 'map' ? 'map' : undefined })
          }
          options={[
            { value: 'list', label: t('team.listView'), icon: ListIcon },
            { value: 'map', label: t('team.mapView'), icon: MapIcon },
          ]}
        />
      )}

      {isTablet ? (
        <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,18rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <div className="min-w-0">{list}</div>
          <aside aria-label={t('team.mapView')} className="min-w-0 md:sticky md:top-(--sticky-top)">
            {mapView}
          </aside>
        </div>
      ) : search.view === 'map' ? (
        mapView
      ) : (
        list
      )}
    </div>
  )
}

interface CountTilesProps {
  counts: TeamAttendanceCounts
  active: TeamFilter | undefined
  onToggle: (filter: TeamFilter) => void
}

/**
 * Hadir, Terlambat, Belum absen, Tidak hadir, Tidak lengkap, Cuti (ATT-13) and Libur; a tap filters
 * the list.
 */
function CountTiles({ counts, active, onToggle }: CountTilesProps) {
  const { t } = useTranslation('attendance')
  return (
    <ul
      aria-label={t('team.counts')}
      className="grid grid-cols-3 gap-2 md:grid-cols-4 xl:grid-cols-7"
    >
      {filters.map((filter) => (
        <li key={filter}>
          <button
            type="button"
            aria-pressed={active === filter}
            onClick={() => onToggle(filter)}
            className={cn(
              'grid min-h-16 w-full gap-0.5 rounded-xl border bg-card px-3 py-2 text-left shadow-xs transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
              active === filter && 'border-primary bg-primary/10 hover:bg-primary/10',
            )}
          >
            <span className="text-xs font-medium text-muted-foreground">
              {t(`team.filters.${filter}`)}
            </span>{' '}
            <span className="text-lg font-semibold tabular-nums">{counts[filter]}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

interface PersonProps {
  person: TeamAttendancePerson
  code: string
  date: string
  /** The team response's timezone, which the times are shown in. */
  timezone: string
  onImageError: () => void
}

/** "Masuk 08.02 · Pulang 17.05" in the team response's timezone. */
function useTimes(timezone: string) {
  const { t, i18n } = useTranslation('attendance')
  const language = i18n.resolvedLanguage ?? 'id'
  return (person: TeamAttendancePerson) =>
    [
      person.firstInAt && t('team.in', { time: formatTime(person.firstInAt, language, timezone) }),
      person.lastOutAt && t('team.out', { time: formatTime(person.lastOutAt, language, timezone) }),
    ]
      .filter(Boolean)
      .join(' · ')
}

function PersonCard({ person, code, date, timezone, onImageError }: PersonProps) {
  const { t, i18n } = useTranslation('attendance')
  const language = i18n.resolvedLanguage ?? 'id'
  const times = useTimes(timezone)
  const place = person.place ? teamPlace(t, person.place, person.flags, language) : undefined
  return (
    <li>
      <Link
        to="/$company/attendance/team/$employeeId"
        params={{ company: code, employeeId: person.employee.employeeId }}
        search={{ month: date.slice(0, 7), day: date }}
        className="flex min-h-14 items-start gap-3 px-4 py-3 transition-colors hover:bg-accent focus-visible:outline-offset-[-2px]"
      >
        <Avatar
          name={person.employee.fullName}
          src={person.employee.avatarUrl}
          onImageError={onImageError}
          decorative
        />
        <div className="grid min-w-0 flex-1 gap-1">
          <p className="truncate text-sm font-medium">{person.employee.fullName}</p>
          {person.employee.primaryPosition && (
            <p className="truncate text-sm text-muted-foreground">
              {person.employee.primaryPosition.title}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-1.5">
            {person.status && <DayStatusBadge status={person.status} />}
            <HalfLeaveBadge leave={person.leave} />
            <PersonTimingBadges person={person} />
          </div>
          <DayLeaveLine leave={person.leave} />
          {times(person) && <p className="text-sm tabular-nums">{times(person)}</p>}
          {place && <p className="text-sm text-pretty text-muted-foreground">{place}</p>}
          <FlagBadges flags={person.flags} />
        </div>
      </Link>
    </li>
  )
}

function PersonTimingBadges({ person }: { person: TeamAttendancePerson }) {
  return (
    <DayTimingBadges
      day={{
        lateMinutes: person.lateMinutes,
        earlyOutMinutes: person.earlyOutMinutes,
        shortMinutes: 0,
      }}
    />
  )
}

function TeamTable({
  people,
  code,
  date,
  timezone,
  onImageError,
}: {
  people: readonly TeamAttendancePerson[]
  code: string
  date: string
  timezone: string
  onImageError: () => void
}) {
  const { t, i18n } = useTranslation('attendance')
  const language = i18n.resolvedLanguage ?? 'id'
  const time = (iso: string | null) => (iso ? formatTime(iso, language, timezone) : '—')
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <Table className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead className="px-4">{t('team.columns.person')}</TableHead>
            <TableHead className="w-36">{t('team.columns.status')}</TableHead>
            <TableHead className="w-16">{t('team.columns.in')}</TableHead>
            <TableHead className="w-16">{t('team.columns.out')}</TableHead>
            <TableHead className="px-4">{t('team.columns.place')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {people.map((person) => (
            <TableRow key={person.employee.employeeId}>
              <TableCell className="px-4">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar
                    name={person.employee.fullName}
                    src={person.employee.avatarUrl}
                    onImageError={onImageError}
                    size="sm"
                    decorative
                  />
                  <div className="grid min-w-0">
                    <Link
                      to="/$company/attendance/team/$employeeId"
                      params={{ company: code, employeeId: person.employee.employeeId }}
                      search={{ month: date.slice(0, 7), day: date }}
                      className="truncate font-medium underline-offset-4 hover:underline"
                    >
                      {person.employee.fullName}
                    </Link>
                    <span className="truncate text-xs text-muted-foreground">
                      {person.employee.primaryPosition?.title ?? '—'}
                    </span>
                  </div>
                </div>
              </TableCell>
              <TableCell className="whitespace-normal">
                <div className="flex flex-col items-start gap-1">
                  {person.status ? <DayStatusBadge status={person.status} /> : '—'}
                  <HalfLeaveBadge leave={person.leave} />
                  <PersonTimingBadges person={person} />
                  <DayLeaveLine leave={person.leave} className="text-xs" />
                </div>
              </TableCell>
              <TableCell className="tabular-nums">{time(person.firstInAt)}</TableCell>
              <TableCell className="tabular-nums">{time(person.lastOutAt)}</TableCell>
              <TableCell className="px-4">
                <div className="grid gap-1">
                  <span className="text-sm text-pretty">
                    {person.place ? teamPlace(t, person.place, person.flags, language) : '—'}
                  </span>
                  <FlagBadges flags={person.flags} />
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

interface TeamMapProps {
  query: QueryLike & { data: TeamAttendanceMap | undefined }
  language: string
}

/**
 * The team's latest clock events of the day on a map (ATT-09), with the work locations as
 * circles, and the people whose latest event has no coordinates listed under it.
 */
function TeamMap({ query, language }: TeamMapProps) {
  const { t } = useTranslation('attendance')
  const data = query.data
  const markers = useMemo<MapMarker[]>(
    () =>
      data
        ? data.markers.map(({ employee, event }) => ({
            id: event.id,
            latitude: event.latitude,
            longitude: event.longitude,
            label: `${employee.fullName} · ${formatTime(event.occurredAt, language, data.timezone)} · ${t(`kinds.${event.kind}`)}`,
            tone: event.flags.includes('outside_location') ? 'warning' : 'default',
          }))
        : [],
    [data, language, t],
  )
  const circles = useMemo<MapCircle[]>(
    () =>
      (data?.locations ?? []).map((location) => ({
        id: location.id,
        latitude: location.latitude,
        longitude: location.longitude,
        radiusM: location.radiusM,
        label: location.name,
      })),
    [data],
  )
  return (
    <QueryStates query={query} loading={<Skeleton className="h-56 w-full rounded-xl md:h-72" />}>
      {data && (
        <div className="grid gap-3">
          <LocationMap label={t('team.map')} markers={markers} circles={circles} />
          {data.markers.length > 0 && (
            <ul aria-label={t('team.onMap')} className="grid gap-1 text-sm">
              {data.markers.map(({ employee, event }) => (
                <li key={event.id} className="flex min-w-0 gap-2">
                  <span className="shrink-0 tabular-nums">
                    {formatTime(event.occurredAt, language, data.timezone)}
                  </span>
                  <span className="min-w-0 truncate">
                    {employee.fullName} · {t(`kinds.${event.kind}`)}
                  </span>
                  <span className="sr-only">
                    {formatCoordinates(event.latitude, event.longitude, language)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {data.withoutLocation.length > 0 && (
            <section aria-labelledby="team-without-location" className="grid gap-1.5">
              <h3 id="team-without-location" className="text-sm font-semibold">
                {t('team.withoutLocation')}
              </h3>
              <ul className="grid gap-1 text-sm text-muted-foreground">
                {data.withoutLocation.map(({ employee, event }) => (
                  <li key={event.id}>
                    <span className="tabular-nums">
                      {formatTime(event.occurredAt, language, data.timezone)}
                    </span>{' '}
                    · {employee.fullName} · {t(`kinds.${event.kind}`)}
                    <FlagList flags={event.flags} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </QueryStates>
  )
}

function FlagList({ flags }: { flags: readonly AttendanceDayFlag[] }) {
  const { t } = useTranslation('attendance')
  if (flags.length === 0) return null
  return <> · {flags.map((flag) => t(`flags.${flag}`)).join(', ')}</>
}
