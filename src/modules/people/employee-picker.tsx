import { keepPreviousData } from '@tanstack/react-query'
import { SearchIcon, UserRoundIcon, XIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  getListEmployeesQueryKey,
  listEmployees,
  useListEmployees,
} from '@/api/generated/endpoints/employees/employees'
import type { EmployeeSummary } from '@/api/generated/model'
import { useCursorList } from '@/api/use-cursor-list'
import { Avatar } from '@/components/avatar'
import { EmptyState } from '@/components/empty-state'
import { FormDialog } from '@/components/form-dialog'
import { List, ListCheckboxItem, ListItem } from '@/components/list'
import { type QueryLike, QueryStates } from '@/components/query-states'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { refetchOnImageError } from '@/lib/presigned-image'
import { useDebouncedValue } from '@/lib/use-debounced-value'
import { cn } from '@/lib/utils'

/** Two queries as one for QueryStates: loading until both loaded, failed if either failed. */
function mergeStates(first: QueryLike, second: QueryLike): QueryLike {
  return {
    data: first.data !== undefined && second.data !== undefined ? first.data : undefined,
    isPending: first.isPending || second.isPending,
    error: first.error ?? second.error,
    fetchStatus:
      first.fetchStatus === 'paused' || second.fetchStatus === 'paused'
        ? 'paused'
        : first.fetchStatus === 'fetching' || second.fetchStatus === 'fetching'
          ? 'fetching'
          : 'idle',
    refetch: () => Promise.all([first.refetch(), second.refetch()]),
  }
}

/** An employee as the pickers show it. */
export interface PickedEmployee {
  id: string
  fullName: string
  employeeNo: string
  /** The person's user account, for choices that name a user (an approval step, APR-01). */
  userId?: string
}

export function pickedFromSummary(employee: EmployeeSummary): PickedEmployee {
  return {
    id: employee.id,
    fullName: employee.person.fullName,
    employeeNo: employee.employeeNo,
    userId: employee.person.id,
  }
}

interface EmployeeSearchDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  /** Employees who cannot be picked (for example the employee themselves). */
  excludeIds?: readonly string[]
  /**
   * Leaves out this employee's direct reports too (the `managerEmployeeId` filter), for example
   * when picking a new manager for them: one of them would create a reporting cycle.
   */
  excludeReportsOf?: string
  onSelect: (employee: PickedEmployee) => void
}

/** Searches the company's active employees (`people.employee.read`). Bottom sheet on mobile. */
export function EmployeeSearchDialog({
  open,
  onOpenChange,
  title,
  description,
  excludeIds = [],
  excludeReportsOf,
  onSelect,
}: EmployeeSearchDialogProps) {
  const { t } = useTranslation('people')
  const inputId = useId()
  const [query, setQuery] = useState('')
  const debouncedQuery = useDebouncedValue(query.trim())
  const employees = useListEmployees(
    { query: debouncedQuery || undefined, status: 'active', limit: 20 },
    { query: { enabled: open, placeholderData: keepPreviousData } },
  )
  const reports = useListEmployees(
    { managerEmployeeId: excludeReportsOf, status: 'active', limit: 100 },
    { query: { enabled: open && excludeReportsOf !== undefined } },
  )
  const reportIds = new Set((reports.data?.data ?? []).map((report) => report.id))
  const items = (employees.data?.data ?? []).filter(
    (employee) => !excludeIds.includes(employee.id) && !reportIds.has(employee.id),
  )
  // Until the reports are known, a report could still be offered: wait for both lists.
  const results = excludeReportsOf === undefined ? employees : mergeStates(employees, reports)

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setQuery('')
        onOpenChange(next)
      }}
      title={title}
      description={description}
    >
      <div className="grid min-w-0 gap-4">
        <div className="grid gap-2">
          <Label htmlFor={inputId}>{t('picker.search')}</Label>
          <div className="relative">
            <SearchIcon
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id={inputId}
              type="search"
              inputMode="search"
              autoComplete="off"
              placeholder={t('picker.searchPlaceholder')}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="pl-9 lg:pl-8"
            />
          </div>
        </div>
        <QueryStates
          compact
          query={results}
          loading={
            <div className="grid gap-2" aria-busy="true">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          }
        >
          {items.length === 0 ? (
            <EmptyState icon={SearchIcon} title={t('picker.empty')} className="py-8" />
          ) : (
            <List aria-label={t('picker.results')} aria-busy={employees.isFetching}>
              {items.map((employee) => (
                <ListItem
                  key={employee.id}
                  leading={
                    <Avatar
                      name={employee.person.fullName}
                      src={employee.person.avatarUrl}
                      onImageError={refetchOnImageError(employees)}
                      decorative
                    />
                  }
                  title={employee.person.fullName}
                  description={[employee.employeeNo, employee.primaryPosition?.title]
                    .filter(Boolean)
                    .join(' · ')}
                  onClick={() => {
                    onSelect(pickedFromSummary(employee))
                    setQuery('')
                  }}
                />
              ))}
            </List>
          )}
        </QueryStates>
      </div>
    </ResponsiveDialog>
  )
}

interface EmployeePickerFieldProps {
  /** The field label; also the dialog title. */
  label: string
  description?: string
  error?: string
  value: PickedEmployee | null
  onChange: (employee: PickedEmployee | null) => void
  excludeIds?: readonly string[]
  /** See EmployeeSearchDialog. */
  excludeReportsOf?: string
  /** Shown in the search dialog, for example why some people are not listed. */
  searchDescription?: string
  disabled?: boolean
  required?: boolean
  className?: string
}

/**
 * A form field that holds one employee: the chosen person (or "Belum dipilih") with buttons to
 * choose, change or clear, and the search dialog behind them.
 */
export function EmployeePickerField({
  label,
  description,
  error,
  value,
  onChange,
  excludeIds,
  excludeReportsOf,
  searchDescription,
  disabled,
  required,
  className,
}: EmployeePickerFieldProps) {
  const { t } = useTranslation('people')
  const { t: tc } = useTranslation()
  const id = useId()
  const [open, setOpen] = useState(false)
  const describedBy = [description ? `${id}-description` : '', error ? `${id}-error` : '']
    .filter(Boolean)
    .join(' ')

  return (
    <fieldset
      aria-describedby={describedBy || undefined}
      className={cn('grid min-w-0 gap-2', className)}
    >
      <legend className="mb-2 text-sm leading-none font-medium select-none">
        {label}
        {required && (
          <>
            <span aria-hidden="true" className="ml-1 text-destructive">
              *
            </span>
            <span className="sr-only">({tc('form.required')})</span>
          </>
        )}
      </legend>
      <div
        className={cn(
          'flex min-h-11 min-w-0 flex-wrap items-center gap-2 rounded-md border border-input px-3 py-1.5 lg:min-h-9',
          error && 'border-destructive',
        )}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2 text-base lg:text-sm">
          {value ? (
            <>
              <Avatar name={value.fullName} size="sm" decorative />
              <span className="min-w-0 truncate">
                {value.fullName}
                {value.employeeNo && (
                  <span className="text-muted-foreground"> · {value.employeeNo}</span>
                )}
              </span>
            </>
          ) : (
            <>
              <UserRoundIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="text-muted-foreground">{t('picker.none')}</span>
            </>
          )}
        </span>
        {!disabled && (
          <span className="flex shrink-0 gap-1">
            <Button type="button" variant="ghost" onClick={() => setOpen(true)}>
              {value ? t('picker.change') : t('picker.choose')}
            </Button>
            {value && !required && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`${t('picker.clear')}: ${label}`}
                onClick={() => onChange(null)}
              >
                <XIcon aria-hidden="true" />
              </Button>
            )}
          </span>
        )}
      </div>
      {description && (
        <p id={`${id}-description`} className="text-sm text-muted-foreground">
          {description}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
      <EmployeeSearchDialog
        open={open}
        onOpenChange={setOpen}
        title={label}
        description={searchDescription}
        excludeIds={excludeIds}
        excludeReportsOf={excludeReportsOf}
        onSelect={(employee) => {
          onChange(employee)
          setOpen(false)
        }}
      />
    </fieldset>
  )
}

interface EmployeeSelectDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  /** The most people that can be picked at once (the API's bulk limit). */
  max?: number
  /** The confirm button, for example "Lanjut". */
  confirmLabel: string
  onConfirm: (employees: PickedEmployee[]) => void
}

const SELECT_PAGE_SIZE = 50

/**
 * Picks several active employees (select mode), for bulk actions such as assigning a schedule
 * (ATT-02): a search, a checkbox list that keeps the choices across searches, and the count with
 * the confirm button pinned at the bottom. A full-screen sheet on phones, a dialog from 768 px.
 */
export function EmployeeSelectDialog({
  open,
  onOpenChange,
  title,
  description,
  max = 200,
  confirmLabel,
  onConfirm,
}: EmployeeSelectDialogProps) {
  const { t } = useTranslation('people')
  const { t: tc } = useTranslation()
  const inputId = useId()
  const [query, setQuery] = useState('')
  const debouncedQuery = useDebouncedValue(query.trim())
  const [selected, setSelected] = useState<ReadonlyMap<string, PickedEmployee>>(new Map())
  const params = {
    query: debouncedQuery || undefined,
    status: 'active' as const,
    limit: SELECT_PAGE_SIZE,
  }
  const employees = useCursorList({
    queryKey: getListEmployeesQueryKey(params),
    fetchPage: (cursor, signal) => listEmployees({ ...params, cursor }, { signal }),
    enabled: open,
  })
  const items = employees.items ?? []
  const full = selected.size >= max

  useEffect(() => {
    if (!open) {
      setQuery('')
      setSelected(new Map())
    }
  }, [open])

  const toggle = (employee: EmployeeSummary, checked: boolean) =>
    setSelected((previous) => {
      const next = new Map(previous)
      if (checked) next.set(employee.id, pickedFromSummary(employee))
      else next.delete(employee.id)
      return next
    })

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {tc('actions.cancel')}
          </Button>
          <Button
            type="button"
            disabled={selected.size === 0}
            onClick={() => onConfirm([...selected.values()])}
          >
            {confirmLabel}
          </Button>
          {/* Last in the DOM, so it sits above the buttons on phones; first from 768 px. */}
          <p
            aria-live="polite"
            className="text-sm font-medium tabular-nums md:order-first md:mr-auto md:self-center"
          >
            {tc('selection.count', { count: selected.size })}
          </p>
        </>
      }
    >
      <div className="grid min-w-0 gap-4">
        <div className="grid gap-2">
          <Label htmlFor={inputId}>{t('picker.search')}</Label>
          <div className="relative">
            <SearchIcon
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id={inputId}
              type="search"
              inputMode="search"
              autoComplete="off"
              placeholder={t('picker.searchPlaceholder')}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="pl-9 lg:pl-8"
            />
          </div>
        </div>
        {full && (
          <p className="rounded-lg bg-info/12 px-3 py-2.5 text-sm font-medium text-info">
            {t('picker.max', { count: max })}
          </p>
        )}
        <QueryStates
          compact
          query={employees}
          loading={
            <div className="grid gap-2" aria-busy="true">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          }
        >
          {items.length === 0 ? (
            <EmptyState icon={SearchIcon} title={t('picker.empty')} className="py-8" />
          ) : (
            <div className="grid gap-3">
              <List aria-label={t('picker.results')} aria-busy={employees.isFetching}>
                {items.map((employee) => {
                  const checked = selected.has(employee.id)
                  return (
                    <ListCheckboxItem
                      key={employee.id}
                      leading={
                        <Avatar
                          name={employee.person.fullName}
                          src={employee.person.avatarUrl}
                          onImageError={refetchOnImageError(employees)}
                          decorative
                        />
                      }
                      title={employee.person.fullName}
                      description={[employee.employeeNo, employee.primaryPosition?.title]
                        .filter(Boolean)
                        .join(' · ')}
                      label={t('picker.selectLabel', { name: employee.person.fullName })}
                      checked={checked}
                      disabled={full && !checked}
                      onCheckedChange={(next) => toggle(employee, next)}
                    />
                  )
                })}
              </List>
              {employees.hasNextPage && (
                <Button
                  type="button"
                  variant="outline"
                  className="justify-self-center"
                  disabled={employees.isFetchingNextPage}
                  onClick={() => void employees.fetchNextPage()}
                >
                  {tc('actions.loadMore')}
                </Button>
              )}
            </div>
          )}
        </QueryStates>
      </div>
    </FormDialog>
  )
}
