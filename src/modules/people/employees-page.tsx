import { useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  EllipsisVerticalIcon,
  FileUpIcon,
  ListChecksIcon,
  MailIcon,
  SearchIcon,
  UserPlusIcon,
} from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useListDepartments } from '@/api/generated/endpoints/departments/departments'
import {
  getListEmployeesQueryKey,
  listEmployees,
} from '@/api/generated/endpoints/employees/employees'
import { useSendInvitations } from '@/api/generated/endpoints/invitations/invitations'
import {
  AccountStatus,
  type EmployeeSummary,
  EmploymentType,
  type MeCompany,
  type SendInvitationsResponse,
} from '@/api/generated/model'
import { problemMessage } from '@/api/problem-message'
import { useCursorList } from '@/api/use-cursor-list'
import { useActiveCompany } from '@/app/navigation'
import { Avatar } from '@/components/avatar'
import { EmptyState } from '@/components/empty-state'
import { type FilterChip, FilterChips, FilterSheet } from '@/components/filter-sheet'
import { FormField } from '@/components/form-field'
import { List, ListCheckboxItem, ListItem } from '@/components/list'
import { PageHeader } from '@/components/page-header'
import { NoAccessState, QueryStates } from '@/components/query-states'
import { SegmentedControl } from '@/components/segmented-control'
import { SelectionBar } from '@/components/selection-bar'
import { StickyActionBar } from '@/components/sticky-action-bar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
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
import { refetchOnImageError } from '@/lib/presigned-image'
import { useDebouncedValue } from '@/lib/use-debounced-value'
import { useMediaQuery } from '@/lib/use-media-query'
import { pageHelp } from '@/modules/help/content/page-help'
import { InviteResultDialog } from '@/modules/iam/invitations/invite-result-dialog'
import { useCan } from '@/modules/iam/permissions'
import { buildTree, flattenTree } from '@/modules/org/departments/tree'
import { AccountStatusBadge } from './account-status-badge'
import { EmploymentStatusBadge } from './employment-status-badge'

export type EmployeeStatusFilter = 'active' | 'ended' | 'all'

export interface EmployeesSearch {
  q?: string
  /** Active employees when missing. */
  status?: 'ended' | 'all'
  departmentId?: string
  type?: EmploymentType
  /** Account status (IAM-03). */
  account?: AccountStatus
}

interface EmployeesPageProps {
  search: EmployeesSearch
  onSearchChange: (search: EmployeesSearch) => void
}

const PAGE_SIZE = 30
/** The API takes at most this many people per invitation request. */
const INVITE_BATCH = 100

/** Whether HR can invite this person from the list: an active employee without a usable link. */
function invitable(employee: EmployeeSummary): boolean {
  return (
    employee.status === 'active' &&
    (employee.accountStatus === 'not_invited' || employee.accountStatus === 'expired')
  )
}

/** Employees (PPL-01): the company's employment records, with search and filters. */
export function EmployeesPage(props: EmployeesPageProps) {
  const { t } = useTranslation('people')
  const company = useActiveCompany()
  const can = useCan()
  if (!company || !can('people.employee.read', company.id)) {
    return (
      <>
        <PageHeader help={pageHelp.people} title={t('list.title')} />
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
  account: AccountStatus | ''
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
  const canInvite = can('iam.invitation.manage', company.id)
  const { t: ti } = useTranslation('iam')
  const queryClient = useQueryClient()
  const invite = useSendInvitations()
  // Selected employees by ID (IAM-03). On mobile, selecting is a mode the user turns on.
  const [selected, setSelected] = useState<ReadonlyMap<string, EmployeeSummary>>(new Map())
  const [selecting, setSelecting] = useState(false)
  const [inviteResult, setInviteResult] = useState<{
    response: SendInvitationsResponse
    names: ReadonlyMap<string, string>
  }>()
  const [resultOpen, setResultOpen] = useState(false)
  const [text, setText] = useState(search.q ?? '')
  const debouncedText = useDebouncedValue(text.trim())
  const [filterOpen, setFilterOpen] = useState(false)
  const status: EmployeeStatusFilter = search.status ?? 'active'
  const current: Draft = {
    status,
    departmentId: search.departmentId ?? '',
    type: search.type ?? '',
    account: search.account ?? '',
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
    accountStatus: search.account,
    limit: PAGE_SIZE,
  }
  const employees = useCursorList({
    queryKey: getListEmployeesQueryKey(params),
    fetchPage: (cursor, signal) => listEmployees({ ...params, cursor }, { signal }),
  })
  const items = employees.items ?? []
  // Photos are presigned URLs that expire (PLT-02): a broken one refetches the list.
  const onImageError = refetchOnImageError(employees)
  const filtered = Boolean(
    search.q || search.status || search.departmentId || search.type || search.account,
  )

  // A new search or filter shows other people: drop a selection they can no longer see.
  const searchKey = JSON.stringify(search)
  // biome-ignore lint/correctness/useExhaustiveDependencies: clear when the search changes
  useEffect(() => {
    setSelected(new Map())
  }, [searchKey])

  const selectableItems = canInvite ? items.filter(invitable) : []
  const toggle = (employee: EmployeeSummary, checked: boolean) =>
    setSelected((previous) => {
      const next = new Map(previous)
      if (checked) next.set(employee.id, employee)
      else next.delete(employee.id)
      return next
    })
  const endSelection = () => {
    setSelected(new Map())
    setSelecting(false)
  }

  const onInvite = async () => {
    const people = [...selected.values()]
    const names = new Map(people.map((employee) => [employee.person.id, employee.person.fullName]))
    const userIds = people.map((employee) => employee.person.id)
    const response: SendInvitationsResponse = { sent: 0, notified: 0, skipped: [] }
    try {
      for (let start = 0; start < userIds.length; start += INVITE_BATCH) {
        const batch = await invite.mutateAsync({
          data: { userIds: userIds.slice(start, start + INVITE_BATCH) },
        })
        response.sent += batch.sent
        response.notified += batch.notified
        response.skipped.push(...batch.skipped)
      }
    } catch (error) {
      toast.error(problemMessage(tc, error))
      return
    } finally {
      await queryClient.invalidateQueries({ queryKey: getListEmployeesQueryKey() })
    }
    endSelection()
    setInviteResult({ response, names })
    setResultOpen(true)
  }

  const apply = (next: Draft) =>
    onSearchChange({
      q: search.q,
      status: next.status === 'active' ? undefined : next.status,
      departmentId: next.departmentId || undefined,
      type: next.type || undefined,
      account: next.account || undefined,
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
      <FormField label={t('list.filterAccount')}>
        <NativeSelect
          value={value.account}
          onChange={(event) =>
            onChange({ ...value, account: event.target.value as AccountStatus | '' })
          }
        >
          <NativeSelectOption value="">{t('list.allAccounts')}</NativeSelectOption>
          {Object.values(AccountStatus).map((account) => (
            <NativeSelectOption key={account} value={account}>
              {t(`accountStatus.${account}`)}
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
    ...(search.account
      ? [
          {
            id: 'account',
            label: t('list.chipAccount', { value: t(`accountStatus.${search.account}`) }),
            onRemove: () => apply({ ...current, account: '' }),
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
  // Secondary actions (PPL-04: the bulk import) live in an overflow menu.
  const moreActions = canManage && (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="icon">
          <EllipsisVerticalIcon aria-hidden="true" />
          <span className="sr-only">{tc('actions.moreActions')}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuItem asChild>
          <Link to="/$company/people/import" params={{ company: code }}>
            <FileUpIcon aria-hidden="true" />
            {t('import.open')}
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )

  return (
    <>
      <PageHeader
        help={pageHelp.people}
        title={t('list.title')}
        description={t('list.description')}
        actions={
          isDesktop && (addButton || moreActions) ? (
            <>
              {addButton}
              {moreActions}
            </>
          ) : undefined
        }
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
              onReset={() =>
                setDraft({ status: 'active', departmentId: '', type: '', account: '' })
              }
            >
              <div className="grid gap-5">{filterFields(draft, setDraft)}</div>
            </FilterSheet>
          )}
          {!isDesktop && canInvite && (
            <Button
              type="button"
              variant={selecting ? 'secondary' : 'outline'}
              aria-pressed={selecting}
              className="max-sm:w-11 max-sm:px-0"
              onClick={() => (selecting ? endSelection() : setSelecting(true))}
            >
              <ListChecksIcon aria-hidden="true" />
              {/* Icon only on phones, so the search field keeps its room. */}
              <span className="max-sm:sr-only">{t('list.select')}</span>
            </Button>
          )}
          {!isDesktop && moreActions}
        </div>
        {isDesktop ? (
          <div className="grid grid-cols-[auto_repeat(3,minmax(0,14rem))] items-end gap-4">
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
            illustration={filtered ? 'search' : 'empty'}
            title={filtered ? t('list.noResults') : t('list.empty')}
            description={filtered ? tc('states.searchHint') : t('list.emptyDescription')}
            action={!filtered && isDesktop ? addButton || undefined : undefined}
          />
        ) : (
          <div className="grid gap-4">
            {isDesktop ? (
              <EmployeesTable
                items={items}
                code={code}
                onImageError={onImageError}
                selection={
                  canInvite
                    ? {
                        selected,
                        selectable: selectableItems,
                        onToggle: toggle,
                        onSet: setSelected,
                      }
                    : undefined
                }
              />
            ) : selecting ? (
              <>
                <p className="text-sm text-muted-foreground">{t('list.selectHint')}</p>
                <List aria-label={t('list.listLabel')}>
                  {items.map((employee) => (
                    <ListCheckboxItem
                      key={employee.id}
                      leading={
                        <Avatar
                          name={employee.person.fullName}
                          src={employee.person.avatarUrl}
                          onImageError={onImageError}
                          decorative
                        />
                      }
                      title={employee.person.fullName}
                      label={
                        invitable(employee)
                          ? t('list.selectLabel', { name: employee.person.fullName })
                          : t('list.notSelectable', { name: employee.person.fullName })
                      }
                      description={employee.employeeNo}
                      meta={<AccountStatusBadge employee={employee} />}
                      checked={selected.has(employee.id)}
                      disabled={!invitable(employee)}
                      onCheckedChange={(checked) => toggle(employee, checked)}
                    />
                  ))}
                </List>
              </>
            ) : (
              <List aria-label={t('list.listLabel')}>
                {items.map((employee) => (
                  <ListItem
                    key={employee.id}
                    leading={
                      <Avatar
                        name={employee.person.fullName}
                        src={employee.person.avatarUrl}
                        onImageError={onImageError}
                        decorative
                      />
                    }
                    title={employee.person.fullName}
                    description={[
                      employee.employeeNo,
                      employee.primaryPosition?.title ?? t('list.noPosition'),
                    ].join(' · ')}
                    meta={
                      <>
                        {/* "Aktif" twice would be confusing: the employment badge shows only
                            when the employment ended or is ending. */}
                        {(employee.status !== 'active' || employee.endDate) && (
                          <EmploymentStatusBadge employee={employee} compact />
                        )}
                        <AccountStatusBadge employee={employee} />
                      </>
                    }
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
      {selected.size > 0 || (selecting && !isDesktop) ? (
        <SelectionBar count={selected.size} onClear={endSelection}>
          <Button
            type="button"
            disabled={selected.size === 0 || invite.isPending}
            onClick={() => void onInvite()}
          >
            <MailIcon aria-hidden="true" />
            {invite.isPending ? ti('invitations.inviting') : ti('invitations.invite')}
          </Button>
        </SelectionBar>
      ) : (
        !isDesktop && addButton && <StickyActionBar>{addButton}</StickyActionBar>
      )}
      <InviteResultDialog
        open={resultOpen}
        onOpenChange={setResultOpen}
        result={inviteResult?.response}
        names={inviteResult?.names ?? new Map()}
      />
    </>
  )
}

interface TableSelection {
  selected: ReadonlyMap<string, EmployeeSummary>
  /** The loaded rows that can be invited. */
  selectable: readonly EmployeeSummary[]
  onToggle: (employee: EmployeeSummary, checked: boolean) => void
  onSet: (selected: ReadonlyMap<string, EmployeeSummary>) => void
}

/** "Select every invitable row": checked, unchecked, or mixed (indeterminate). */
function SelectAllCheckbox({ selection }: { selection: TableSelection }) {
  const { t } = useTranslation('people')
  const ref = useRef<HTMLInputElement>(null)
  const count = selection.selectable.filter((row) => selection.selected.has(row.id)).length
  const all = count > 0 && count === selection.selectable.length
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = count > 0 && !all
  }, [count, all])
  return (
    <input
      ref={ref}
      type="checkbox"
      className="size-4 accent-primary"
      aria-label={t('list.selectAll')}
      checked={all}
      disabled={selection.selectable.length === 0}
      onChange={(event) =>
        selection.onSet(
          new Map(
            event.target.checked ? selection.selectable.map((row) => [row.id, row] as const) : [],
          ),
        )
      }
    />
  )
}

interface EmployeesTableProps {
  items: EmployeeSummary[]
  code: string
  /** A photo failed to load (its presigned URL expired): refetch the list. */
  onImageError: () => void
  /** Row checkboxes for inviting (IAM-03), with `iam.invitation.manage` only. */
  selection?: TableSelection
}

function EmployeesTable({ items, code, onImageError, selection }: EmployeesTableProps) {
  const { t } = useTranslation('people')
  const format = useFormat()
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <Table className="table-fixed">
        <TableHeader>
          <TableRow>
            {selection && (
              <TableHead className="w-12 pr-0 pl-4">
                <SelectAllCheckbox selection={selection} />
              </TableHead>
            )}
            <TableHead className={selection ? undefined : 'px-4'}>
              {t('list.columns.name')}
            </TableHead>
            <TableHead className="w-24">{t('list.columns.number')}</TableHead>
            <TableHead>{t('list.columns.placement')}</TableHead>
            <TableHead className="w-40">{t('list.columns.type')}</TableHead>
            <TableHead className="w-28">{t('list.columns.status')}</TableHead>
            <TableHead className="w-44 px-4">{t('list.columns.account')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((employee) => (
            <TableRow
              key={employee.id}
              data-state={selection?.selected.has(employee.id) ? 'selected' : undefined}
            >
              {selection && (
                <TableCell className="pr-0 pl-4">
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    aria-label={
                      invitable(employee)
                        ? t('list.selectLabel', { name: employee.person.fullName })
                        : t('list.notSelectable', { name: employee.person.fullName })
                    }
                    checked={selection.selected.has(employee.id)}
                    disabled={!invitable(employee)}
                    onChange={(event) => selection.onToggle(employee, event.target.checked)}
                  />
                </TableCell>
              )}
              <TableCell className={selection ? undefined : 'px-4'}>
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar
                    name={employee.person.fullName}
                    src={employee.person.avatarUrl}
                    onImageError={onImageError}
                    size="sm"
                    decorative
                  />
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
              <TableCell>
                <div className="grid min-w-0">
                  <span className="truncate">{employee.primaryPosition?.title ?? '—'}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {employee.department?.name ?? '—'}
                  </span>
                </div>
              </TableCell>
              <TableCell className="truncate">
                {t(`employmentType.${employee.employmentType}`)}
              </TableCell>
              <TableCell>
                <EmploymentStatusBadge employee={employee} compact />
              </TableCell>
              <TableCell className="px-4">
                <div className="grid justify-items-start gap-1">
                  <AccountStatusBadge employee={employee} withDate={false} />
                  {employee.accountStatus === 'invited' && employee.invitation && (
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {format.date(employee.invitation.sentAt)}
                    </span>
                  )}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
