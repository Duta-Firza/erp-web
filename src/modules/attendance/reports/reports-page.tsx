import { CalendarRangeIcon, CheckIcon, SearchIcon, TriangleAlertIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useListDepartments } from '@/api/generated/endpoints/departments/departments'
import { useListWorkLocations } from '@/api/generated/endpoints/work-locations/work-locations'
import {
  AttendanceDayStatus,
  AttendanceEventFlag,
  EmploymentType,
  type MeCompany,
  WorkArrangement,
} from '@/api/generated/model'
import { useActiveCompany } from '@/app/navigation'
import { type FilterChip, FilterChips, FilterSheet } from '@/components/filter-sheet'
import { FormField } from '@/components/form-field'
import { NoAccessState } from '@/components/query-states'
import { SegmentedControl } from '@/components/segmented-control'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Switch } from '@/components/ui/switch'
import { formatLocale } from '@/lib/format'
import { mediaQueries } from '@/lib/media'
import { useDebouncedValue } from '@/lib/use-debounced-value'
import { useMediaQuery } from '@/lib/use-media-query'
import { cn } from '@/lib/utils'
import { useCan } from '@/modules/iam/permissions'
import { buildTree, flattenTree } from '@/modules/org/departments/tree'
import { isDay, todayIn, useCompanyTimezone } from '@/modules/people/dates'
import { ExportReport } from './export-report'
import {
  flagsOf,
  periodOf,
  periodProblem,
  type ReportsSearch,
  sharedParams,
  viewOf,
} from './report-search'
import { DailyView, EventsView, RecapView } from './report-views'

interface ReportsPageProps {
  search: ReportsSearch
  onSearchChange: (search: ReportsSearch) => void
}

/** "Laporan" (ATT-10): the recap, daily and events reports, with filters and an export. */
export function ReportsPage(props: ReportsPageProps) {
  const company = useActiveCompany()
  const can = useCan()
  if (!company || !can('attendance.report.read', company.id)) return <NoAccessState />
  return <Reports company={company} {...props} />
}

/** The filters as the sheet and the toolbar edit them. */
interface Draft {
  from: string
  to: string
  departmentId: string
  workLocationId: string
  type: EmploymentType | ''
  arrangement: WorkArrangement | ''
  status: AttendanceDayStatus | ''
  flags: AttendanceEventFlag[]
  voided: boolean
}

/** "1–31 Des 2026": a period in the UI language. */
export function formatPeriod(from: string, to: string, language: string): string {
  const format = new Intl.DateTimeFormat(formatLocale(language), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
  return format.formatRange(new Date(`${from}T00:00:00Z`), new Date(`${to}T00:00:00Z`))
}

function Reports({ company, search, onSearchChange }: ReportsPageProps & { company: MeCompany }) {
  const { t, i18n } = useTranslation('attendance')
  const { t: tp } = useTranslation('people')
  const language = i18n.resolvedLanguage ?? 'id'
  const can = useCan()
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const isWide = useMediaQuery(mediaQueries.xl)
  const today = todayIn(useCompanyTimezone())
  const searchId = useId()
  const code = company.code.toLowerCase()
  const view = viewOf(search)
  const { from, to } = periodOf(search, today)
  const problem = periodProblem(view, from, to)
  const [text, setText] = useState(search.q ?? '')
  const debounced = useDebouncedValue(text.trim())
  const [filterOpen, setFilterOpen] = useState(false)
  const current: Draft = {
    from,
    to,
    departmentId: search.departmentId ?? '',
    workLocationId: search.workLocationId ?? '',
    type: search.type ?? '',
    arrangement: search.arrangement ?? '',
    status: search.status ?? '',
    flags: flagsOf(search),
    voided: search.voided === true,
  }
  const [draft, setDraft] = useState<Draft>(current)
  const [draftError, setDraftError] = useState<string>()

  useEffect(() => {
    if ((search.q ?? '') !== debounced) onSearchChange({ ...search, q: debounced || undefined })
  }, [debounced, search, onSearchChange])

  const departments = useListDepartments({ includeArchived: 'true' })
  const departmentOptions = flattenTree(buildTree(departments.data?.data ?? []))
  const locations = useListWorkLocations({ limit: 100, includeArchived: 'true' })

  const apply = (next: Draft) =>
    onSearchChange({
      view: search.view,
      q: search.q,
      // This month is the default: keep the URL short.
      ...(!(next.from === `${today.slice(0, 7)}-01` && next.to === periodOf({}, today).to) && {
        from: next.from,
        to: next.to,
      }),
      departmentId: next.departmentId || undefined,
      workLocationId: next.workLocationId || undefined,
      type: next.type || undefined,
      arrangement: next.arrangement || undefined,
      status: next.status || undefined,
      flags: next.flags.length > 0 ? next.flags.join(',') : undefined,
      voided: next.voided ? true : undefined,
    })

  const problemText = (value: 'invalid' | 'tooLong' | null, forView = view) => {
    if (value === 'invalid') return t('reports.periodInvalid')
    if (value === 'tooLong') {
      return forView === 'recap'
        ? t('reports.periodTooLongRecap')
        : t('reports.periodTooLongDetail')
    }
    return undefined
  }

  const filterFields = (value: Draft, onChange: (next: Draft) => void, inline: boolean) => (
    <>
      <FormField label={t('reports.from')}>
        <Input
          type="date"
          value={value.from}
          onChange={(event) => {
            if (isDay(event.target.value)) onChange({ ...value, from: event.target.value })
          }}
        />
      </FormField>
      <FormField label={t('reports.to')} error={inline ? undefined : draftError}>
        <Input
          type="date"
          value={value.to}
          onChange={(event) => {
            if (isDay(event.target.value)) onChange({ ...value, to: event.target.value })
          }}
        />
      </FormField>
      <FormField label={t('reports.department')}>
        <NativeSelect
          value={value.departmentId}
          onChange={(event) => onChange({ ...value, departmentId: event.target.value })}
        >
          <NativeSelectOption value="">{t('reports.allDepartments')}</NativeSelectOption>
          {departmentOptions.map(({ item, depth }) => (
            <NativeSelectOption key={item.id} value={item.id}>
              {`${' '.repeat(Math.min(depth, 4) * 2)}${item.name}`}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FormField>
      <FormField label={t('reports.workLocation')}>
        <NativeSelect
          value={value.workLocationId}
          onChange={(event) => onChange({ ...value, workLocationId: event.target.value })}
        >
          <NativeSelectOption value="">{t('reports.allWorkLocations')}</NativeSelectOption>
          {(locations.data?.data ?? []).map((location) => (
            <NativeSelectOption key={location.id} value={location.id}>
              {location.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FormField>
      <FormField label={t('reports.employmentType')}>
        <NativeSelect
          value={value.type}
          onChange={(event) =>
            onChange({ ...value, type: event.target.value as EmploymentType | '' })
          }
        >
          <NativeSelectOption value="">{t('reports.allEmploymentTypes')}</NativeSelectOption>
          {Object.values(EmploymentType).map((type) => (
            <NativeSelectOption key={type} value={type}>
              {tp(`employmentType.${type}`)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FormField>
      <FormField label={t('reports.workArrangement')}>
        <NativeSelect
          value={value.arrangement}
          onChange={(event) =>
            onChange({ ...value, arrangement: event.target.value as WorkArrangement | '' })
          }
        >
          <NativeSelectOption value="">{t('reports.allWorkArrangements')}</NativeSelectOption>
          {Object.values(WorkArrangement).map((arrangement) => (
            <NativeSelectOption key={arrangement} value={arrangement}>
              {tp(`workArrangement.${arrangement}`)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FormField>
      {view === 'daily' && (
        <FormField label={t('reports.status')}>
          <NativeSelect
            value={value.status}
            onChange={(event) =>
              onChange({ ...value, status: event.target.value as AttendanceDayStatus | '' })
            }
          >
            <NativeSelectOption value="">{t('reports.allStatuses')}</NativeSelectOption>
            {Object.values(AttendanceDayStatus).map((status) => (
              <NativeSelectOption key={status} value={status}>
                {t(`days.status.${status}`)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FormField>
      )}
      {view === 'events' && (
        <FlagChips
          value={value.flags}
          onChange={(flags) => onChange({ ...value, flags })}
          className={inline ? 'col-span-full' : undefined}
        />
      )}
      {view === 'events' && (
        <VoidedSwitch
          checked={value.voided}
          onCheckedChange={(voided) => onChange({ ...value, voided })}
          className={inline ? 'col-span-full' : undefined}
        />
      )}
    </>
  )

  const departmentName = departments.data?.data.find((item) => item.id === search.departmentId)
  const locationName = locations.data?.data.find((item) => item.id === search.workLocationId)
  const chips: FilterChip[] = [
    ...(search.departmentId
      ? [
          {
            id: 'department',
            label: t('reports.chips.department', { value: departmentName?.name ?? '…' }),
            onRemove: () => apply({ ...current, departmentId: '' }),
          },
        ]
      : []),
    ...(search.workLocationId
      ? [
          {
            id: 'workLocation',
            label: t('reports.chips.workLocation', { value: locationName?.name ?? '…' }),
            onRemove: () => apply({ ...current, workLocationId: '' }),
          },
        ]
      : []),
    ...(search.type
      ? [
          {
            id: 'type',
            label: t('reports.chips.employmentType', {
              value: tp(`employmentType.${search.type}`),
            }),
            onRemove: () => apply({ ...current, type: '' }),
          },
        ]
      : []),
    ...(search.arrangement
      ? [
          {
            id: 'arrangement',
            label: t('reports.chips.workArrangement', {
              value: tp(`workArrangement.${search.arrangement}`),
            }),
            onRemove: () => apply({ ...current, arrangement: '' }),
          },
        ]
      : []),
    ...(view === 'daily' && search.status
      ? [
          {
            id: 'status',
            label: t('reports.chips.status', { value: t(`days.status.${search.status}`) }),
            onRemove: () => apply({ ...current, status: '' }),
          },
        ]
      : []),
    ...(view === 'events'
      ? current.flags.map((flag) => ({
          id: `flag-${flag}`,
          label: t('reports.chips.flag', { value: t(`flags.${flag}`) }),
          onRemove: () =>
            apply({ ...current, flags: current.flags.filter((item) => item !== flag) }),
        }))
      : []),
    ...(view === 'events' && current.voided
      ? [
          {
            id: 'voided',
            label: t('reports.chips.voided'),
            onRemove: () => apply({ ...current, voided: false }),
          },
        ]
      : []),
  ]

  const openFilters = (open: boolean) => {
    if (open) {
      setDraft(current)
      setDraftError(undefined)
    }
    setFilterOpen(open)
  }
  const shared = sharedParams(search, today)
  const exportParams = {
    ...shared,
    ...(view === 'daily' && search.status && { status: search.status }),
    ...(view === 'events' && search.flags && { flags: search.flags }),
    ...(view === 'events' && search.voided && { includeVoided: 'true' as const }),
  }
  const period = formatPeriod(from, to, language)
  const context = {
    isDesktop,
    code,
    canOpenPerson: can('attendance.record.read', company.id),
  }
  const exportButton = can('attendance.report.export', company.id) && !problem && (
    <ExportReport view={view} params={exportParams} period={period} menu={isDesktop} />
  )

  return (
    <div className="grid min-w-0 grid-cols-1 gap-4">
      <SegmentedControl
        label={t('reports.views.label')}
        value={view}
        onValueChange={(next) =>
          onSearchChange({ ...search, view: next === 'recap' ? undefined : next })
        }
        options={(['recap', 'daily', 'events'] as const).map((value) => ({
          value,
          label: t(`reports.views.${value}`),
        }))}
      />

      <div className="grid grid-cols-1 gap-3">
        <div className="flex items-end gap-2">
          {isDesktop ? (
            <div className="grid min-w-0 flex-1 gap-2 lg:max-w-sm">
              <Label htmlFor={searchId}>{t('reports.search')}</Label>
              <SearchField id={searchId} value={text} onChange={setText} />
            </div>
          ) : (
            <Button
              type="button"
              variant="outline"
              className="min-w-0 flex-1 shrink justify-start"
              onClick={() => openFilters(true)}
            >
              <CalendarRangeIcon aria-hidden="true" />
              <span className="truncate">{t('reports.periodButton', { period })}</span>
            </Button>
          )}
          {!isDesktop && (
            <FilterSheet
              open={filterOpen}
              onOpenChange={openFilters}
              activeCount={chips.length}
              onApply={() => {
                const issue = periodProblem(view, draft.from, draft.to)
                if (issue) {
                  setDraftError(problemText(issue))
                  return
                }
                apply(draft)
                setFilterOpen(false)
              }}
              onReset={() => {
                setDraft({
                  ...periodOf({}, today),
                  departmentId: '',
                  workLocationId: '',
                  type: '',
                  arrangement: '',
                  status: '',
                  flags: [],
                  voided: false,
                })
                setDraftError(undefined)
              }}
            >
              <div className="grid gap-5">
                {filterFields(
                  draft,
                  (next) => {
                    setDraft(next)
                    setDraftError(undefined)
                  },
                  false,
                )}
              </div>
            </FilterSheet>
          )}
          {exportButton && <div className="ml-auto">{exportButton}</div>}
        </div>
        {isDesktop ? (
          <div className="grid grid-cols-4 items-end gap-4">
            {filterFields(current, apply, true)}
          </div>
        ) : (
          <>
            <div className="grid gap-2">
              <Label htmlFor={searchId} className="sr-only">
                {t('reports.search')}
              </Label>
              <SearchField id={searchId} value={text} onChange={setText} />
            </div>
            <FilterChips chips={chips} />
          </>
        )}
      </div>

      {problem ? (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-lg bg-warning/12 px-3 py-2.5 text-sm font-medium text-warning"
        >
          <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {problemText(problem)}
        </p>
      ) : view === 'recap' ? (
        <RecapView params={shared} isWide={isWide} {...context} />
      ) : view === 'daily' ? (
        <DailyView
          params={{ ...shared, status: search.status }}
          canRecordOut={can('attendance.event.manage', company.id)}
          isWide={isWide}
          {...context}
        />
      ) : (
        <EventsView
          params={{
            ...shared,
            flags: search.flags,
            ...(search.voided && { includeVoided: 'true' as const }),
          }}
          {...context}
        />
      )}
    </div>
  )
}

function SearchField({
  id,
  value,
  onChange,
}: {
  id: string
  value: string
  onChange: (value: string) => void
}) {
  const { t } = useTranslation('attendance')
  return (
    <div className="relative">
      <SearchIcon
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <Input
        id={id}
        type="search"
        inputMode="search"
        autoComplete="off"
        placeholder={t('reports.searchPlaceholder')}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="pl-9 lg:pl-8"
      />
    </div>
  )
}

const FLAGS = Object.values(AttendanceEventFlag)

/** "Termasuk yang dibatalkan" (ATT-12): the events view also lists voided events. */
function VoidedSwitch({
  checked,
  onCheckedChange,
  className,
}: {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  className?: string
}) {
  const { t } = useTranslation('attendance')
  const id = useId()
  return (
    <div className={cn('flex items-start justify-between gap-4 sm:justify-start', className)}>
      <div className="grid gap-1">
        <label htmlFor={id} className="text-sm font-medium">
          {t('reports.includeVoided')}
        </label>
        <p className="text-sm text-muted-foreground">{t('reports.includeVoidedHint')}</p>
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  )
}

/** The events view's flags as toggle chips: events with any of the chosen flags. */
function FlagChips({
  value,
  onChange,
  className,
}: {
  value: readonly AttendanceEventFlag[]
  onChange: (value: AttendanceEventFlag[]) => void
  className?: string
}) {
  const { t } = useTranslation('attendance')
  const hintId = useId()
  const toggle = (flag: AttendanceEventFlag, checked: boolean) => {
    const next = new Set(value)
    if (checked) next.add(flag)
    else next.delete(flag)
    onChange(FLAGS.filter((candidate) => next.has(candidate)))
  }
  return (
    <fieldset className={cn('grid min-w-0 gap-2', className)} aria-describedby={hintId}>
      <legend className="mb-2 text-sm leading-none font-medium">{t('reports.flags')}</legend>
      <div className="flex flex-wrap gap-2">
        {FLAGS.map((flag) => {
          const checked = value.includes(flag)
          return (
            <label
              key={flag}
              className={cn(
                'relative flex min-h-11 cursor-pointer items-center justify-center gap-1 rounded-md border px-3 text-sm font-medium transition-colors select-none lg:min-h-9',
                'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring',
                checked
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-input text-foreground hover:bg-accent',
              )}
            >
              <input
                type="checkbox"
                className="sr-only"
                checked={checked}
                onChange={(event) => toggle(flag, event.target.checked)}
              />
              {checked && <CheckIcon className="size-4 shrink-0" aria-hidden="true" />}
              {t(`flags.${flag}`)}
            </label>
          )
        })}
      </div>
      <p id={hintId} className="text-sm text-muted-foreground">
        {t('reports.flagsHint')}
      </p>
    </fieldset>
  )
}
