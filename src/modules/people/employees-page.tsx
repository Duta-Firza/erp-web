import { Link } from '@tanstack/react-router'
import { SearchIcon, UserPlusIcon, UsersIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useListDepartments } from '@/api/generated/endpoints/departments/departments'
import {
  getListEmployeesQueryKey,
  listEmployees,
} from '@/api/generated/endpoints/employees/employees'
import { type EmployeeSummary, EmploymentType, type MeCompany } from '@/api/generated/model'
import { useCursorList } from '@/api/use-cursor-list'
import { useActiveCompany } from '@/app/navigation'
import { Avatar } from '@/components/avatar'
import { EmptyState } from '@/components/empty-state'
import { type FilterChip, FilterChips, FilterSheet } from '@/components/filter-sheet'
import { FormField } from '@/components/form-field'
import { List, ListItem } from '@/components/list'
import { PageHeader } from '@/components/page-header'
import { NoAccessState, QueryStates } from '@/components/query-states'
import { SegmentedControl } from '@/components/segmented-control'
import { StickyActionBar } from '@/components/sticky-action-bar'
import { Button } from '@/components/ui/button'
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
import { useDebouncedValue } from '@/lib/use-debounced-value'
import { useMediaQuery } from '@/lib/use-media-query'
import { useCan } from '@/modules/iam/permissions'
import { buildTree, flattenTree } from '@/modules/org/departments/tree'
import { EmploymentStatusBadge } from './employment-status-badge'

export type EmployeeStatusFilter = 'active' | 'ended' | 'all'

export interface EmployeesSearch {
  q?: string
  /** Active employees when missing. */
  status?: 'ended' | 'all'
  departmentId?: string
  type?: EmploymentType
}

interface EmployeesPageProps {
  search: EmployeesSearch
  onSearchChange: (search: EmployeesSearch) => void
}

const PAGE_SIZE = 30

/** Employees (PPL-01): the company's employment records, with search and filters. */
export function EmployeesPage(props: EmployeesPageProps) {
  const { t } = useTranslation('people')
  const company = useActiveCompany()
  const can = useCan()
  if (!company || !can('people.employee.read', company.id)) {
    return (
      <>
        <PageHeader title={t('list.title')} />
        <NoAccessState />
      </>
    )
  }
  return <Employees company={company} {...props} />
}

interface Draft {
  status: EmployeeStatusFilter
  departmentId: string
  type: EmploymentType | ''
}

function Employees({
  company,
  search,
  onSearchChange,
}: EmployeesPageProps & { company: MeCompany }) {
  const { t } = useTranslation('people')
  const { t: tc } = useTranslation()
  const can = useCan()
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const searchId = useId()
  const code = company.code.toLowerCase()
  const canManage = can('people.employee.manage', company.id)
  const [text, setText] = useState(search.q ?? '')
  const debouncedText = useDebouncedValue(text.trim())
  const [filterOpen, setFilterOpen] = useState(false)
  const status: EmployeeStatusFilter = search.status ?? 'active'
  const current: Draft = {
    status,
    departmentId: search.departmentId ?? '',
    type: search.type ?? '',
  }
  const [draft, setDraft] = useState<Draft>(current)

  useEffect(() => {
    if ((search.q ?? '') !== debouncedText) {
      onSearchChange({ ...search, q: debouncedText || undefined })
    }
  }, [debouncedText, search, onSearchChange])

  const departments = useListDepartments({ includeArchived: 'true' })
  const departmentOptions = flattenTree(buildTree(departments.data?.data ?? []))
  const departmentName = departments.data?.data.find(
    (department) => department.id === search.departmentId,
  )?.name

  const params = {
    query: search.q,
    status: status === 'all' ? undefined : status,
    departmentId: search.departmentId,
    employmentType: search.type,
    limit: PAGE_SIZE,
  }
  const employees = useCursorList({
    queryKey: getListEmployeesQueryKey(params),
    fetchPage: (cursor, signal) => listEmployees({ ...params, cursor }, { signal }),
  })
  const items = employees.items ?? []
  const filtered = Boolean(search.q || search.status || search.departmentId || search.type)

  const apply = (next: Draft) =>
    onSearchChange({
      q: search.q,
      status: next.status === 'active' ? undefined : next.status,
      departmentId: next.departmentId || undefined,
      type: next.type || undefined,
    })
  const statusLabel = (value: EmployeeStatusFilter) =>
    value === 'all' ? t('list.allStatuses') : t(`status.${value}`)

  const filterFields = (value: Draft, onChange: (next: Draft) => void) => (
    <>
      <SegmentedControl
        label={t('list.filterStatus')}
        value={value.status}
        onValueChange={(next) => onChange({ ...value, status: next })}
        options={(['active', 'ended', 'all'] as const).map((option) => ({
          value: option,
          label: statusLabel(option),
        }))}
      />
      <FormField label={t('list.filterDepartment')}>
        <NativeSelect
          value={value.departmentId}
          onChange={(event) => onChange({ ...value, departmentId: event.target.value })}
        >
          <NativeSelectOption value="">{t('list.allDepartments')}</NativeSelectOption>
          {departmentOptions.map(({ item, depth }) => (
            <NativeSelectOption key={item.id} value={item.id}>
              {`${' '.repeat(Math.min(depth, 4))}${item.name}`}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FormField>
      <FormField label={t('list.filterType')}>
        <NativeSelect
          value={value.type}
          onChange={(event) =>
            onChange({ ...value, type: event.target.value as EmploymentType | '' })
          }
        >
          <NativeSelectOption value="">{t('list.allTypes')}</NativeSelectOption>
          {Object.values(EmploymentType).map((type) => (
            <NativeSelectOption key={type} value={type}>
              {t(`employmentType.${type}`)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FormField>
    </>
  )

  const chips: FilterChip[] = [
    ...(search.status
      ? [
          {
            id: 'status',
            label: t('list.chipStatus', { value: statusLabel(search.status) }),
            onRemove: () => apply({ ...current, status: 'active' }),
          },
        ]
      : []),
    ...(search.departmentId
      ? [
          {
            id: 'department',
            label: t('list.chipDepartment', { value: departmentName ?? '…' }),
            onRemove: () => apply({ ...current, departmentId: '' }),
          },
        ]
      : []),
    ...(search.type
      ? [
          {
            id: 'type',
            label: t('list.chipType', { value: t(`employmentType.${search.type}`) }),
            onRemove: () => apply({ ...current, type: '' }),
          },
        ]
      : []),
  ]

  const addButton = canManage && (
    <Button asChild>
      <Link to="/$company/people/new" params={{ company: code }}>
        <UserPlusIcon aria-hidden="true" />
        {t('list.add')}
      </Link>
    </Button>
  )

  return (
    <>
      <PageHeader
        title={t('list.title')}
        description={t('list.description')}
        actions={isDesktop ? addButton : undefined}
      />

      <div className="mb-4 grid gap-3">
        <div className="flex items-end gap-2">
          <div className="grid min-w-0 flex-1 gap-2 lg:max-w-sm">
            <Label htmlFor={searchId} className="sr-only lg:not-sr-only">
              {t('list.search')}
            </Label>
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
                placeholder={t('list.searchPlaceholder')}
                value={text}
                onChange={(event) => setText(event.target.value)}
                className="pl-9 lg:pl-8"
              />
            </div>
          </div>
          {!isDesktop && (
            <FilterSheet
              open={filterOpen}
              onOpenChange={(open) => {
                if (open) setDraft(current)
                setFilterOpen(open)
              }}
              activeCount={chips.length}
              onApply={() => {
                apply(draft)
                setFilterOpen(false)
              }}
              onReset={() => setDraft({ status: 'active', departmentId: '', type: '' })}
            >
              <div className="grid gap-5">{filterFields(draft, setDraft)}</div>
            </FilterSheet>
          )}
        </div>
        {isDesktop ? (
          <div className="grid grid-cols-[auto_minmax(0,16rem)_minmax(0,16rem)] items-end gap-4">
            {filterFields(current, apply)}
          </div>
        ) : (
          <FilterChips chips={chips} />
        )}
      </div>

      <QueryStates
        query={employees}
        loading={
          <div className="grid gap-2" aria-busy="true">
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
          </div>
        }
      >
        {items.length === 0 ? (
          <EmptyState
            icon={filtered ? SearchIcon : UsersIcon}
            title={filtered ? t('list.noResults') : t('list.empty')}
            description={filtered ? undefined : t('list.emptyDescription')}
            action={!filtered && isDesktop ? addButton || undefined : undefined}
          />
        ) : (
          <div className="grid gap-4">
            {isDesktop ? (
              <EmployeesTable items={items} code={code} />
            ) : (
              <List aria-label={t('list.listLabel')}>
                {items.map((employee) => (
                  <ListItem
                    key={employee.id}
                    leading={<Avatar name={employee.person.fullName} decorative />}
                    title={employee.person.fullName}
                    description={[
                      employee.employeeNo,
                      employee.primaryPosition?.title ?? t('list.noPosition'),
                    ].join(' · ')}
                    trailing={<EmploymentStatusBadge employee={employee} compact />}
                    to="/$company/people/$employeeId"
                    params={{ company: code, employeeId: employee.id }}
                  />
                ))}
              </List>
            )}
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
      {!isDesktop && addButton && <StickyActionBar>{addButton}</StickyActionBar>}
    </>
  )
}

function EmployeesTable({ items, code }: { items: EmployeeSummary[]; code: string }) {
  const { t } = useTranslation('people')
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <Table className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead className="px-4">{t('list.columns.name')}</TableHead>
            <TableHead className="w-28">{t('list.columns.number')}</TableHead>
            <TableHead>{t('list.columns.position')}</TableHead>
            <TableHead>{t('list.columns.department')}</TableHead>
            <TableHead className="w-40">{t('list.columns.type')}</TableHead>
            <TableHead className="w-36 px-4">{t('list.columns.status')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((employee) => (
            <TableRow key={employee.id}>
              <TableCell className="px-4">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={employee.person.fullName} size="sm" decorative />
                  <div className="grid min-w-0">
                    <Link
                      to="/$company/people/$employeeId"
                      params={{ company: code, employeeId: employee.id }}
                      className="truncate font-medium underline-offset-4 hover:underline"
                    >
                      {employee.person.fullName}
                    </Link>
                    <span className="truncate text-xs text-muted-foreground">
                      {employee.person.email}
                    </span>
                  </div>
                </div>
              </TableCell>
              <TableCell className="truncate tabular-nums">{employee.employeeNo}</TableCell>
              <TableCell className="truncate">{employee.primaryPosition?.title ?? '—'}</TableCell>
              <TableCell className="truncate">{employee.department?.name ?? '—'}</TableCell>
              <TableCell className="truncate">
                {t(`employmentType.${employee.employmentType}`)}
              </TableCell>
              <TableCell className="px-4">
                <EmploymentStatusBadge employee={employee} compact />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
