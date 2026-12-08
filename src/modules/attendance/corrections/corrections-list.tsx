import { Link } from '@tanstack/react-router'
import { SearchIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  getListAttendanceCorrectionsQueryKey,
  listAttendanceCorrections,
} from '@/api/generated/endpoints/attendance/attendance'
import { useListDepartments } from '@/api/generated/endpoints/departments/departments'
import {
  type AttendanceCorrection,
  AttendanceCorrectionStatus,
  type ListAttendanceCorrectionsParams,
} from '@/api/generated/model'
import { useCursorList } from '@/api/use-cursor-list'
import { useActiveCompany } from '@/app/navigation'
import { EmptyState } from '@/components/empty-state'
import { type FilterChip, FilterChips, FilterSheet } from '@/components/filter-sheet'
import { FormField } from '@/components/form-field'
import { LoadMore } from '@/components/load-more'
import { NoAccessState, QueryStates } from '@/components/query-states'
import { StatusBadge } from '@/components/status-badge'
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
import { useFormat } from '@/lib/format'
import { mediaQueries } from '@/lib/media'
import { useDebouncedValue } from '@/lib/use-debounced-value'
import { useMediaQuery } from '@/lib/use-media-query'
import { cn } from '@/lib/utils'
import { useCan } from '@/modules/iam/permissions'
import { buildTree, flattenTree } from '@/modules/org/departments/tree'
import { formatDay, isDay } from '@/modules/people/dates'
import { CorrectionStatusBadge } from './correction-parts'

/** `/$company/attendance/corrections`: the HR list's filters. */
export interface CorrectionsSearch {
  status?: AttendanceCorrectionStatus
  /** The corrected days, at most 3 months; the API defaults to the 3 months up to today. */
  from?: string
  to?: string
  departmentId?: string
  q?: string
}

interface CorrectionsListPageProps {
  search: CorrectionsSearch
  onSearchChange: (search: CorrectionsSearch) => void
}

const PAGE_SIZE = 50

/** At most 3 months between the first and last corrected day, as the API checks it. */
export function periodTooLong(from: string | undefined, to: string | undefined): boolean {
  if (!from || !to) return false
  const [year = 0, month = 1, day = 1] = from.split('-').map(Number)
  const limit = new Date(Date.UTC(year, month - 1 + 3, day))
  return Date.parse(to) >= limit.getTime() || to < from
}

/** "Menunggu Siti Rahma" from the approval summary, while it waits. */
function waitingFor(item: AttendanceCorrection): string[] {
  if (item.status !== 'pending' || !item.approval) return []
  return item.approval.pendingApprovers.map((person) => person.fullName)
}

/**
 * "Koreksi" in Absensi (`/$company/attendance/corrections`, ATT-12, `attendance.record.read`):
 * every correction of the company by status, a period of corrected days, department and search.
 * Cards below 1024 px, a table from there; each opens the correction's detail.
 */
export function CorrectionsListPage({ search, onSearchChange }: CorrectionsListPageProps) {
  const { t, i18n } = useTranslation('attendance')
  const language = i18n.resolvedLanguage ?? 'id'
  const company = useActiveCompany()
  const can = useCan()
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const readable = Boolean(company && can('attendance.record.read', company.id))
  const code = company?.code.toLowerCase() ?? ''
  const searchId = useId()
  const [text, setText] = useState(search.q ?? '')
  const debouncedText = useDebouncedValue(text.trim(), 300)
  const [filterOpen, setFilterOpen] = useState(false)
  const [draft, setDraft] = useState({
    from: search.from ?? '',
    to: search.to ?? '',
    departmentId: search.departmentId ?? '',
  })
  const departments = useListDepartments(
    { includeArchived: 'true' },
    { query: { enabled: readable } },
  )
  const departmentOptions = flattenTree(buildTree(departments.data?.data ?? []))
  const tooLong = periodTooLong(search.from, search.to)

  // biome-ignore lint/correctness/useExhaustiveDependencies: only a settled search changes the URL
  useEffect(() => {
    if ((search.q ?? '') !== debouncedText) {
      onSearchChange({ ...search, q: debouncedText || undefined })
    }
  }, [debouncedText])

  const params: ListAttendanceCorrectionsParams = {
    ...(search.status && { status: search.status }),
    ...(search.from && { from: search.from }),
    ...(search.to && { to: search.to }),
    ...(search.departmentId && { departmentId: search.departmentId }),
    ...(search.q && { q: search.q }),
  }
  const list = useCursorList({
    queryKey: getListAttendanceCorrectionsQueryKey({ ...params, limit: PAGE_SIZE }),
    fetchPage: (cursor, signal) =>
      listAttendanceCorrections({ ...params, limit: PAGE_SIZE, cursor }, { signal }),
    enabled: readable && !tooLong,
  })

  if (!readable) return <NoAccessState />

  const departmentName = (id: string) =>
    departments.data?.data.find((department) => department.id === id)?.name ?? ''
  const chips: FilterChip[] = [
    ...(search.from || search.to
      ? [
          {
            id: 'period',
            label: `${t('corrections.list.period')}: ${[search.from, search.to]
              .map((date) => (date ? formatDay(date, language) : '…'))
              .join(' – ')}`,
            onRemove: () => onSearchChange({ ...search, from: undefined, to: undefined }),
          },
        ]
      : []),
    ...(search.departmentId
      ? [
          {
            id: 'department',
            label: `${t('corrections.list.department')}: ${departmentName(search.departmentId)}`,
            onRemove: () => onSearchChange({ ...search, departmentId: undefined }),
          },
        ]
      : []),
  ]
  const applyFilters = (next: typeof draft) =>
    onSearchChange({
      ...search,
      from: isDay(next.from) ? next.from : undefined,
      to: isDay(next.to) ? next.to : undefined,
      departmentId: next.departmentId || undefined,
    })
  const filterFields = (value: typeof draft, onChange: (next: typeof draft) => void) => (
    <>
      <FormField label={t('corrections.list.from')}>
        <Input
          type="date"
          value={value.from}
          onChange={(event) => onChange({ ...value, from: event.target.value })}
        />
      </FormField>
      <FormField label={t('corrections.list.to')}>
        <Input
          type="date"
          value={value.to}
          onChange={(event) => onChange({ ...value, to: event.target.value })}
        />
      </FormField>
      <FormField label={t('corrections.list.department')}>
        <NativeSelect
          className="w-full"
          value={value.departmentId}
          onChange={(event) => onChange({ ...value, departmentId: event.target.value })}
        >
          <NativeSelectOption value="">{t('corrections.list.allDepartments')}</NativeSelectOption>
          {departmentOptions.map(({ item, depth }) => (
            <NativeSelectOption key={item.id} value={item.id}>
              {`${' '.repeat(Math.min(depth, 4) * 2)}${item.name}`}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FormField>
    </>
  )

  const statuses = [undefined, ...Object.values(AttendanceCorrectionStatus)] as const

  return (
    <div className="grid min-w-0 gap-4">
      <fieldset className="grid min-w-0 gap-2">
        <legend className="mb-2 text-sm font-medium">{t('corrections.list.status')}</legend>
        <ul className="flex flex-wrap gap-2">
          {statuses.map((status) => (
            <li key={status ?? 'all'}>
              <button
                type="button"
                aria-pressed={search.status === status}
                onClick={() => onSearchChange({ ...search, status })}
                className={cn(
                  'inline-flex min-h-11 items-center rounded-full border px-3 text-sm font-medium transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:min-h-8',
                  search.status === status &&
                    'border-primary bg-primary/10 text-primary hover:bg-primary/10',
                )}
              >
                {status ? t(`corrections.status.${status}`) : t('corrections.list.allStatuses')}
              </button>
            </li>
          ))}
        </ul>
      </fieldset>

      <div className="flex min-w-0 flex-wrap items-end gap-2">
        <div className="relative min-w-0 flex-1 basis-56">
          <Label htmlFor={searchId} className="sr-only">
            {t('corrections.list.search')}
          </Label>
          <SearchIcon
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            id={searchId}
            type="search"
            className="pl-9"
            placeholder={t('corrections.list.searchPlaceholder')}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </div>
        {!isDesktop && (
          <FilterSheet
            open={filterOpen}
            onOpenChange={(open) => {
              if (open) {
                setDraft({
                  from: search.from ?? '',
                  to: search.to ?? '',
                  departmentId: search.departmentId ?? '',
                })
              }
              setFilterOpen(open)
            }}
            activeCount={chips.length}
            onApply={() => {
              applyFilters(draft)
              setFilterOpen(false)
            }}
            onReset={() => setDraft({ from: '', to: '', departmentId: '' })}
          >
            {filterFields(draft, setDraft)}
          </FilterSheet>
        )}
      </div>
      {isDesktop ? (
        <div className="grid grid-cols-3 items-end gap-4">
          {filterFields(
            {
              from: search.from ?? '',
              to: search.to ?? '',
              departmentId: search.departmentId ?? '',
            },
            applyFilters,
          )}
        </div>
      ) : (
        <FilterChips chips={chips} />
      )}

      {tooLong ? (
        <p
          role="alert"
          className="rounded-lg bg-warning/12 px-3 py-2.5 text-sm font-medium text-warning"
        >
          {t('corrections.list.periodTooLong')}
        </p>
      ) : (
        <QueryStates
          query={list}
          loading={<Skeleton className="h-48 w-full rounded-xl" aria-busy="true" />}
        >
          {list.items &&
            (list.items.length === 0 ? (
              Object.keys(params).length > 0 ? (
                <EmptyState
                  illustration="search"
                  title={t('corrections.list.emptyFiltered')}
                  description={t('corrections.list.emptyFilteredDescription')}
                />
              ) : (
                <EmptyState
                  illustration="empty"
                  title={t('corrections.list.empty')}
                  description={t('corrections.list.emptyDescription')}
                />
              )
            ) : (
              <div className="grid gap-4">
                {isDesktop ? (
                  <CorrectionsTable items={list.items} code={code} />
                ) : (
                  <CorrectionCards items={list.items} code={code} />
                )}
                <LoadMore
                  hasNextPage={list.hasNextPage}
                  isFetchingNextPage={list.isFetchingNextPage}
                  fetchNextPage={list.fetchNextPage}
                />
              </div>
            ))}
        </QueryStates>
      )}
    </div>
  )
}

interface RowsProps {
  items: readonly AttendanceCorrection[]
  code: string
}

function CorrectionCards({ items, code }: RowsProps) {
  const { t, i18n } = useTranslation('attendance')
  const language = i18n.resolvedLanguage ?? 'id'
  return (
    <ul aria-label={t('corrections.list.label')} className="grid gap-3 md:grid-cols-2">
      {items.map((item) => {
        const waiting = waitingFor(item)
        return (
          <li key={item.id} className="min-w-0">
            <Link
              to="/$company/attendance/corrections/$correctionId"
              params={{ company: code, correctionId: item.id }}
              className="grid h-full min-w-0 content-start gap-1.5 rounded-xl border bg-card p-4 transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <div className="flex min-w-0 items-start justify-between gap-2">
                <div className="grid min-w-0">
                  <span className="truncate font-medium">{item.employee.fullName}</span>
                  <span className="text-sm text-muted-foreground">
                    {formatDay(item.date, language)}
                  </span>
                </div>
                <CorrectionStatusBadge status={item.status} />
              </div>
              <p className="text-sm text-pretty tabular-nums">{item.changeSummary}</p>
              {waiting.length > 0 && (
                <p className="text-sm text-muted-foreground">
                  {t('corrections.list.waitingFor', { names: waiting.join(', ') })}
                </p>
              )}
              {item.origin === 'hr' && (
                <StatusBadge status="info" className="justify-self-start">
                  {t('corrections.byHr')}
                </StatusBadge>
              )}
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

function CorrectionsTable({ items, code }: RowsProps) {
  const { t, i18n } = useTranslation('attendance')
  const language = i18n.resolvedLanguage ?? 'id'
  const format = useFormat()
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <Table aria-label={t('corrections.list.label')} className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead className="w-[20%] px-4">{t('corrections.list.columns.person')}</TableHead>
            <TableHead className="w-28">{t('corrections.list.columns.date')}</TableHead>
            <TableHead>{t('corrections.list.columns.changes')}</TableHead>
            <TableHead className="w-32">{t('corrections.list.columns.status')}</TableHead>
            <TableHead className="w-[16%]">{t('corrections.list.columns.waitingFor')}</TableHead>
            <TableHead className="w-36 px-4">{t('corrections.list.columns.submitted')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => (
            <TableRow key={item.id} className="align-top">
              <TableCell className="px-4 whitespace-normal">
                <Link
                  to="/$company/attendance/corrections/$correctionId"
                  params={{ company: code, correctionId: item.id }}
                  className="font-medium break-words underline-offset-4 hover:underline"
                >
                  {item.employee.fullName}
                </Link>
                <span className="block text-xs text-muted-foreground">
                  {item.employee.employeeNo}
                </span>
              </TableCell>
              <TableCell className="tabular-nums">{formatDay(item.date, language)}</TableCell>
              <TableCell className="whitespace-normal tabular-nums">{item.changeSummary}</TableCell>
              <TableCell className="whitespace-normal">
                <div className="flex flex-col items-start gap-1">
                  <CorrectionStatusBadge status={item.status} />
                  {item.origin === 'hr' && (
                    <StatusBadge status="info">{t('corrections.byHr')}</StatusBadge>
                  )}
                </div>
              </TableCell>
              <TableCell className="whitespace-normal text-sm">
                {waitingFor(item).join(', ') || '—'}
              </TableCell>
              <TableCell className="px-4 whitespace-normal text-sm tabular-nums">
                {format.dateTime(item.createdAt)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
