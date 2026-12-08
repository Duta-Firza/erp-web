import { Link } from '@tanstack/react-router'
import {
  ClipboardPlusIcon,
  EllipsisIcon,
  FileUpIcon,
  GiftIcon,
  ScaleIcon,
  SearchIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import { type ReactNode, useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useListDepartments } from '@/api/generated/endpoints/departments/departments'
import { useGetLeaveSettings, useListLeaveTypes } from '@/api/generated/endpoints/leave/leave'
import { useListWorkLocations } from '@/api/generated/endpoints/work-locations/work-locations'
import {
  EmploymentType,
  type LeaveReportView,
  LeaveRequestOrigin,
  LeaveRequestStatus,
  LedgerEntryType,
} from '@/api/generated/model'
import { useActiveCompany } from '@/app/navigation'
import { FilterSheet } from '@/components/filter-sheet'
import { FormField } from '@/components/form-field'
import { NoAccessState } from '@/components/query-states'
import { SegmentedControl } from '@/components/segmented-control'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { YearSwitcher } from '@/components/year-switcher'
import { mediaQueries } from '@/lib/media'
import { useDebouncedValue } from '@/lib/use-debounced-value'
import { useMediaQuery } from '@/lib/use-media-query'
import { useCan } from '@/modules/iam/permissions'
import { buildTree, flattenTree } from '@/modules/org/departments/tree'
import { todayIn, useCompanyTimezone } from '@/modules/people/dates'
import { LeaveExport } from './leave-export'
import { BalancesView, LedgerView, RequestsView } from './manage-views'

/** `/$company/leave/manage`: the view and its filters. */
export interface ManageSearch {
  /** "Saldo" when missing. */
  view?: 'requests' | 'ledger'
  /** Saldo: the tracked type (annual leave when missing) and the leave year. */
  leaveTypeId?: string
  year?: number
  departmentId?: string
  workLocationId?: string
  employmentType?: EmploymentType
  /** Saldo: ended employments ("Saldo akhir"). */
  ended?: true
  /** Pengajuan and Mutasi: the period (this month when missing), at most 12 months. */
  from?: string
  to?: string
  status?: LeaveRequestStatus
  origin?: LeaveRequestOrigin
  entryType?: LedgerEntryType
  q?: string
}

interface ManagePageProps {
  search: ManageSearch
  onSearchChange: (search: ManageSearch) => void
}

/** The first and last day of the month of `today`. */
function thisMonth(today: string): { from: string; to: string } {
  const [year = 2000, month = 1] = today.split('-').map(Number)
  const last = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10)
  return { from: `${today.slice(0, 7)}-01`, to: last }
}

/** Whether a period is longer than 12 months (or reversed), as the API checks it. */
export function periodTooLong(from: string, to: string): boolean {
  if (to < from) return true
  const [year = 0, month = 1, day = 1] = from.split('-').map(Number)
  return Date.parse(to) >= Date.UTC(year + 1, month - 1, day)
}

/**
 * "Cuti · Kelola" (`/$company/leave/manage`, LEV-08): "Saldo" (every employment's numbers for a
 * tracked type and leave year), "Pengajuan" (every request of a period) and "Mutasi" (the ledger
 * rows of a period), each with filters and "Ekspor"; and HR's actions: bulk grants, the opening
 * balance import, recording leave and the reconciliation.
 */
export function ManagePage({ search, onSearchChange }: ManagePageProps) {
  const { t } = useTranslation('leave')
  const { t: tPeople } = useTranslation('people')
  const company = useActiveCompany()
  const can = useCan()
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const today = todayIn(useCompanyTimezone())
  const searchId = useId()
  const code = company?.code.toLowerCase() ?? ''
  const has = (permission: Parameters<typeof can>[0]) =>
    Boolean(company && can(permission, company.id))
  const readsBalances = has('leave.balance.read')
  const readsRequests = has('leave.record.read')
  const canAdjust = has('leave.balance.adjust')
  const canRecord = has('leave.request.manage')
  const canExport = has('leave.report.export')
  const types = useListLeaveTypes(undefined, { query: { enabled: has('leave.type.read') } })
  const settings = useGetLeaveSettings({ query: { enabled: has('leave.type.read') } })
  const departments = useListDepartments({}, { query: { enabled: readsBalances || readsRequests } })
  const locations = useListWorkLocations({ limit: 100 }, { query: { enabled: readsBalances } })
  const departmentOptions = flattenTree(buildTree(departments.data?.data ?? []))
  const [text, setText] = useState(search.q ?? '')
  const debounced = useDebouncedValue(text.trim(), 300)
  const [filterOpen, setFilterOpen] = useState(false)
  const [draft, setDraft] = useState<ManageSearch>(search)

  // biome-ignore lint/correctness/useExhaustiveDependencies: only a settled search changes the URL
  useEffect(() => {
    if ((search.q ?? '') !== debounced) onSearchChange({ ...search, q: debounced || undefined })
  }, [debounced])

  const views = [
    ...(readsBalances ? [{ value: 'balances' as const, label: t('manage.views.balances') }] : []),
    ...(readsRequests ? [{ value: 'requests' as const, label: t('manage.views.requests') }] : []),
    ...(readsBalances ? [{ value: 'ledger' as const, label: t('manage.views.ledger') }] : []),
  ]
  if (views.length === 0) return <NoAccessState />
  const asked: LeaveReportView = search.view ?? 'balances'
  const view = views.some((option) => option.value === asked)
    ? asked
    : (views[0]?.value ?? 'balances')

  const tracked = (types.data ?? []).filter((type) => type.policy.tracksBalance && !type.archived)
  const leaveTypeId =
    search.leaveTypeId ?? tracked.find((type) => type.category === 'annual')?.id ?? tracked[0]?.id
  const year = search.year ?? Number(today.slice(0, 4))
  const period = {
    from: search.from ?? thisMonth(today).from,
    to: search.to ?? thisMonth(today).to,
  }
  const tooLong = view !== 'balances' && periodTooLong(period.from, period.to)

  const balanceParams = {
    ...(leaveTypeId && { leaveTypeId }),
    periodStart: `${year}-01-01`,
    ...(search.departmentId && { departmentId: search.departmentId }),
    ...(search.workLocationId && { workLocationId: search.workLocationId }),
    ...(search.employmentType && { employmentType: search.employmentType }),
    ...(search.ended && { employmentStatus: 'ended' as const }),
    ...(search.q && { q: search.q }),
  }
  const requestParams = {
    ...period,
    ...(search.status && { status: search.status }),
    ...(search.leaveTypeId && { leaveTypeId: search.leaveTypeId }),
    ...(search.departmentId && { departmentId: search.departmentId }),
    ...(search.origin && { origin: search.origin }),
    ...(search.q && { q: search.q }),
  }
  const ledgerParams = {
    ...period,
    ...(search.entryType && { entryType: search.entryType }),
    ...(search.leaveTypeId && { leaveTypeId: search.leaveTypeId }),
    ...(search.departmentId && { departmentId: search.departmentId }),
    ...(search.q && { q: search.q }),
  }
  const exportParams =
    view === 'balances' ? balanceParams : view === 'requests' ? requestParams : ledgerParams

  const select = (
    label: string,
    value: string | undefined,
    onChange: (value: string | undefined) => void,
    options: readonly { value: string; label: string }[],
    allLabel?: string,
  ) => (
    <FormField label={label}>
      <NativeSelect
        className="w-full"
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value || undefined)}
      >
        {allLabel !== undefined && <NativeSelectOption value="">{allLabel}</NativeSelectOption>}
        {options.map((option) => (
          <NativeSelectOption key={option.value} value={option.value}>
            {option.label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </FormField>
  )
  const departmentSelect = (value: ManageSearch, onChange: (next: ManageSearch) => void) =>
    select(
      t('manage.filters.department'),
      value.departmentId,
      (departmentId) => onChange({ ...value, departmentId }),
      departmentOptions.map(({ item, depth }) => ({
        value: item.id,
        label: `${' '.repeat(Math.min(depth, 4) * 2)}${item.name}`,
      })),
      t('manage.filters.allDepartments'),
    )
  const typeOptions = (onlyTracked: boolean) =>
    (onlyTracked ? tracked : (types.data ?? [])).map((type) => ({
      value: type.id,
      label: type.name,
    }))
  const periodFields = (value: ManageSearch, onChange: (next: ManageSearch) => void) => (
    <>
      <FormField label={t('manage.filters.from')}>
        <Input
          type="date"
          value={value.from ?? period.from}
          onChange={(event) => onChange({ ...value, from: event.target.value || undefined })}
        />
      </FormField>
      <FormField label={t('manage.filters.to')}>
        <Input
          type="date"
          value={value.to ?? period.to}
          onChange={(event) => onChange({ ...value, to: event.target.value || undefined })}
        />
      </FormField>
    </>
  )
  const filterFields = (value: ManageSearch, onChange: (next: ManageSearch) => void): ReactNode => {
    if (view === 'balances') {
      return (
        <>
          {select(
            t('manage.filters.type'),
            value.leaveTypeId ?? leaveTypeId,
            (id) => onChange({ ...value, leaveTypeId: id }),
            typeOptions(true),
          )}
          {departmentSelect(value, onChange)}
          {select(
            t('manage.filters.workLocation'),
            value.workLocationId,
            (workLocationId) => onChange({ ...value, workLocationId }),
            (locations.data?.data ?? []).map((location) => ({
              value: location.id,
              label: location.name,
            })),
            t('manage.filters.allWorkLocations'),
          )}
          {select(
            t('manage.filters.employmentType'),
            value.employmentType,
            (employmentType) =>
              onChange({ ...value, employmentType: employmentType as EmploymentType | undefined }),
            Object.values(EmploymentType).map((type) => ({
              value: type,
              label: tPeople(`employmentType.${type}`),
            })),
            t('manage.filters.allEmploymentTypes'),
          )}
          {select(
            t('manage.filters.employmentStatus'),
            value.ended ? 'ended' : 'active',
            (status) => onChange({ ...value, ended: status === 'ended' ? true : undefined }),
            [
              { value: 'active', label: tPeople('status.active') },
              { value: 'ended', label: tPeople('status.ended') },
            ],
          )}
        </>
      )
    }
    if (view === 'requests') {
      return (
        <>
          {periodFields(value, onChange)}
          {select(
            t('manage.filters.status'),
            value.status,
            (status) => onChange({ ...value, status: status as LeaveRequestStatus | undefined }),
            Object.values(LeaveRequestStatus).map((status) => ({
              value: status,
              label: t(`detail.status.${status}`),
            })),
            t('manage.filters.allStatuses'),
          )}
          {select(
            t('manage.filters.type'),
            value.leaveTypeId,
            (id) => onChange({ ...value, leaveTypeId: id }),
            typeOptions(false),
            t('manage.filters.allTypes'),
          )}
          {departmentSelect(value, onChange)}
          {select(
            t('manage.filters.origin'),
            value.origin,
            (origin) => onChange({ ...value, origin: origin as LeaveRequestOrigin | undefined }),
            Object.values(LeaveRequestOrigin).map((origin) => ({
              value: origin,
              label: t(`manage.filters.origins.${origin}`),
            })),
            t('manage.filters.allOrigins'),
          )}
        </>
      )
    }
    return (
      <>
        {periodFields(value, onChange)}
        {select(
          t('manage.filters.entryType'),
          value.entryType,
          (entryType) =>
            onChange({ ...value, entryType: entryType as LedgerEntryType | undefined }),
          Object.values(LedgerEntryType).map((type) => ({
            value: type,
            label: t(`manage.entryTypes.${type}`),
          })),
          t('manage.filters.allEntryTypes'),
        )}
        {select(
          t('manage.filters.type'),
          value.leaveTypeId,
          (id) => onChange({ ...value, leaveTypeId: id }),
          typeOptions(false),
          t('manage.filters.allTypes'),
        )}
        {departmentSelect(value, onChange)}
      </>
    )
  }
  const activeFilters = [
    search.departmentId,
    search.workLocationId,
    search.employmentType,
    search.ended,
    search.from,
    search.to,
    search.status,
    search.origin,
    search.entryType,
    view !== 'balances' && search.leaveTypeId,
  ].filter(Boolean).length
  const filtered = activeFilters > 0 || Boolean(search.q)

  const actions = [
    ...(canAdjust
      ? [
          {
            id: 'bulk',
            icon: GiftIcon,
            label: t('manage.actions.bulkGrant'),
            to: '/$company/leave/manage/bulk-grant' as const,
          },
          {
            id: 'import',
            icon: FileUpIcon,
            label: t('manage.actions.import'),
            to: '/$company/leave/manage/opening-import' as const,
          },
        ]
      : []),
    ...(canRecord
      ? [
          {
            id: 'record',
            icon: ClipboardPlusIcon,
            label: t('manage.actions.record'),
            to: '/$company/leave/manage/record' as const,
          },
        ]
      : []),
    ...(readsBalances
      ? [
          {
            id: 'reconciliation',
            icon: ScaleIcon,
            label: t('manage.actions.reconciliation'),
            to: '/$company/leave/manage/reconciliation' as const,
          },
        ]
      : []),
  ]
  const startDate = settings.data?.leaveStartDate
  const openingMissing = Boolean(
    settings.data &&
      !settings.data.openingBalanceRecorded &&
      startDate &&
      (Date.parse(today) - Date.parse(startDate)) / 86_400_000 < 60,
  )

  return (
    <div className="grid min-w-0 gap-4">
      {openingMissing && (
        <div className="flex flex-wrap items-start gap-2 rounded-lg bg-warning/12 px-3 py-2.5 text-sm font-medium text-warning">
          <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="min-w-0 flex-1 text-pretty">{t('manage.openingMissing')}</p>
          {canAdjust && (
            <Link
              to="/$company/leave/manage/opening-import"
              params={{ company: code }}
              className="flex min-h-11 items-center underline underline-offset-4 lg:min-h-0"
            >
              {t('manage.actions.import')}
            </Link>
          )}
        </div>
      )}
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <SegmentedControl
          label={t('manage.views.label')}
          value={view}
          options={views}
          onValueChange={(next) =>
            onSearchChange({ view: next === 'balances' ? undefined : next, q: search.q })
          }
        />
        <div className="flex flex-wrap items-center gap-2">
          {canExport && !tooLong && (
            <LeaveExport view={view} params={exportParams} menu={isDesktop} />
          )}
          {actions.length > 0 &&
            (isDesktop ? (
              actions.map((action) => (
                <Button key={action.id} variant="outline" asChild>
                  <Link to={action.to} params={{ company: code }}>
                    <action.icon aria-hidden="true" />
                    {action.label}
                  </Link>
                </Button>
              ))
            ) : (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="outline" size="icon">
                    <EllipsisIcon aria-hidden="true" />
                    <span className="sr-only">{t('manage.actions.more')}</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-64">
                  <DropdownMenuLabel>{t('manage.actions.label')}</DropdownMenuLabel>
                  {actions.map((action) => (
                    <DropdownMenuItem key={action.id} asChild>
                      <Link to={action.to} params={{ company: code }}>
                        <action.icon aria-hidden="true" />
                        {action.label}
                      </Link>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            ))}
        </div>
      </div>

      <div className="flex min-w-0 flex-wrap items-end gap-2">
        <div className="relative min-w-0 flex-1 basis-56">
          <Label htmlFor={searchId} className="sr-only">
            {t('manage.filters.search')}
          </Label>
          <SearchIcon
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            id={searchId}
            type="search"
            className="pl-9"
            placeholder={t('manage.filters.searchPlaceholder')}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </div>
        {view === 'balances' && (
          <YearSwitcher
            label={t('manage.filters.year')}
            year={year}
            max={Number(today.slice(0, 4)) + 1}
            onYearChange={(next) => onSearchChange({ ...search, year: next })}
          />
        )}
        {!isDesktop && (
          <FilterSheet
            open={filterOpen}
            onOpenChange={(open) => {
              if (open) setDraft(search)
              setFilterOpen(open)
            }}
            activeCount={activeFilters}
            onApply={() => {
              onSearchChange(draft)
              setFilterOpen(false)
            }}
            onReset={() => setDraft({ view: search.view, q: search.q, year: search.year })}
          >
            {filterFields(draft, setDraft)}
          </FilterSheet>
        )}
      </div>
      {isDesktop && (
        <div className="grid grid-cols-5 items-end gap-4">
          {filterFields(search, onSearchChange)}
        </div>
      )}

      {tooLong ? (
        <p
          role="alert"
          className="rounded-lg bg-warning/12 px-3 py-2.5 text-sm font-medium text-warning"
        >
          {t('manage.filters.periodTooLong')}
        </p>
      ) : view === 'balances' ? (
        leaveTypeId ? (
          <BalancesView params={balanceParams} code={code} table={isDesktop} filtered={filtered} />
        ) : null
      ) : view === 'requests' ? (
        <RequestsView params={requestParams} code={code} table={isDesktop} filtered={filtered} />
      ) : (
        <LedgerView params={ledgerParams} code={code} table={isDesktop} filtered={filtered} />
      )}
    </div>
  )
}
