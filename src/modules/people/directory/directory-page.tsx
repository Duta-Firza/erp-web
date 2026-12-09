import { Link } from '@tanstack/react-router'
import { SearchIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useListDepartments } from '@/api/generated/endpoints/departments/departments'
import {
  getListDirectoryQueryKey,
  listDirectory,
} from '@/api/generated/endpoints/directory/directory'
import { useListWorkLocations } from '@/api/generated/endpoints/work-locations/work-locations'
import type { DirectoryCard, MeCompany } from '@/api/generated/model'
import { useCursorList } from '@/api/use-cursor-list'
import { useActiveCompany } from '@/app/navigation'
import { Avatar } from '@/components/avatar'
import { EmptyState } from '@/components/empty-state'
import { type FilterChip, FilterChips, FilterSheet } from '@/components/filter-sheet'
import { FormField } from '@/components/form-field'
import { List, ListItem } from '@/components/list'
import { PageHeader } from '@/components/page-header'
import { NoAccessState, QueryStates } from '@/components/query-states'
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
import { refetchOnImageError } from '@/lib/presigned-image'
import { useDebouncedValue } from '@/lib/use-debounced-value'
import { useMediaQuery } from '@/lib/use-media-query'
import { useCan } from '@/modules/iam/permissions'
import { buildTree, flattenTree } from '@/modules/org/departments/tree'
import { DirectoryProfileView } from './directory-profile'

export interface DirectorySearch {
  q?: string
  departmentId?: string
  workLocationId?: string
  /** The profile open beside the list (from 768 px). */
  employee?: string
}

interface DirectoryPageProps {
  search: DirectorySearch
  onSearchChange: (search: DirectorySearch) => void
}

const PAGE_SIZE = 30

/**
 * The employee directory (PPL-03): the company's active employees, searchable by name, position
 * and department, filterable by department and work location. Cards that open the profile page on
 * phones; a list beside the open profile on tablets; a table with a side profile panel on desktop.
 */
export function DirectoryPage(props: DirectoryPageProps) {
  const { t } = useTranslation('people')
  const company = useActiveCompany()
  const can = useCan()
  if (!company || !can('people.directory.read', company.id)) {
    return (
      <>
        <PageHeader title={t('directory.title')} />
        <NoAccessState />
      </>
    )
  }
  return <Directory company={company} {...props} />
}

interface Draft {
  departmentId: string
  workLocationId: string
}

function Directory({
  company,
  search,
  onSearchChange,
}: DirectoryPageProps & { company: MeCompany }) {
  const { t } = useTranslation('people')
  const { t: tc } = useTranslation()
  const can = useCan()
  const isTablet = useMediaQuery(mediaQueries.md)
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const searchId = useId()
  const code = company.code.toLowerCase()
  const [text, setText] = useState(search.q ?? '')
  const debouncedText = useDebouncedValue(text.trim())
  const [filterOpen, setFilterOpen] = useState(false)
  const current: Draft = {
    departmentId: search.departmentId ?? '',
    workLocationId: search.workLocationId ?? '',
  }
  const [draft, setDraft] = useState<Draft>(current)

  useEffect(() => {
    if ((search.q ?? '') !== debouncedText) {
      onSearchChange({ ...search, q: debouncedText || undefined })
    }
  }, [debouncedText, search, onSearchChange])

  // Employees can read the work locations but not the departments: the department filter shows
  // only to those who can (the search still matches department names).
  const canFilterDepartments = can('org.department.read', company.id)
  const departments = useListDepartments(
    { includeArchived: 'false' },
    { query: { enabled: canFilterDepartments } },
  )
  const departmentOptions = flattenTree(buildTree(departments.data?.data ?? []))
  const canFilterLocations = can('org.work_location.read', company.id)
  const locations = useListWorkLocations({ limit: 100 }, { query: { enabled: canFilterLocations } })
  const hasFilters = canFilterDepartments || canFilterLocations
  const locationOptions = locations.data?.data ?? []

  const params = {
    query: search.q,
    departmentId: search.departmentId,
    workLocationId: search.workLocationId,
    limit: PAGE_SIZE,
  }
  const people = useCursorList({
    queryKey: getListDirectoryQueryKey(params),
    fetchPage: (cursor, signal) => listDirectory({ ...params, cursor }, { signal }),
  })
  const items = people.items ?? []
  const onImageError = refetchOnImageError(people)
  const filtered = Boolean(search.q || search.departmentId || search.workLocationId)
  // From 768 px the profile opens beside the list; on phones it is its own page.
  const open = isTablet ? search.employee : undefined

  const apply = (next: Draft) =>
    onSearchChange({
      q: search.q,
      departmentId: next.departmentId || undefined,
      workLocationId: next.workLocationId || undefined,
    })
  const filterFields = (value: Draft, onChange: (next: Draft) => void) => (
    <>
      {canFilterDepartments && (
        <FormField label={t('directory.filterDepartment')}>
          <NativeSelect
            value={value.departmentId}
            onChange={(event) => onChange({ ...value, departmentId: event.target.value })}
          >
            <NativeSelectOption value="">{t('list.allDepartments')}</NativeSelectOption>
            {departmentOptions.map(({ item, depth }) => (
              <NativeSelectOption key={item.id} value={item.id}>
                {`${' '.repeat(Math.min(depth, 4))}${item.name}`}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FormField>
      )}
      {canFilterLocations && (
        <FormField label={t('directory.filterLocation')}>
          <NativeSelect
            value={value.workLocationId}
            onChange={(event) => onChange({ ...value, workLocationId: event.target.value })}
          >
            <NativeSelectOption value="">{t('directory.allLocations')}</NativeSelectOption>
            {locationOptions.map((location) => (
              <NativeSelectOption key={location.id} value={location.id}>
                {location.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FormField>
      )}
    </>
  )
  const departmentName = departments.data?.data.find(
    (item) => item.id === search.departmentId,
  )?.name
  const locationName = locationOptions.find((item) => item.id === search.workLocationId)?.name
  const chips: FilterChip[] = [
    ...(search.departmentId
      ? [
          {
            id: 'department',
            label: t('list.chipDepartment', { value: departmentName ?? '…' }),
            onRemove: () => apply({ ...current, departmentId: '' }),
          },
        ]
      : []),
    ...(search.workLocationId
      ? [
          {
            id: 'location',
            label: t('directory.chipLocation', { value: locationName ?? '…' }),
            onRemove: () => apply({ ...current, workLocationId: '' }),
          },
        ]
      : []),
  ]
  const summaryOf = (person: DirectoryCard) =>
    [person.primaryPosition?.title, person.department?.name].filter(Boolean).join(' · ') ||
    t('directory.noPosition')

  const list = (
    <QueryStates
      query={people}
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
          title={filtered ? t('directory.noResults') : t('directory.empty')}
          description={filtered ? tc('states.searchHint') : undefined}
        />
      ) : (
        <div className="grid gap-4">
          {isDesktop ? (
            <div className="overflow-hidden rounded-xl border bg-card">
              <Table className="table-fixed">
                <TableHeader>
                  <TableRow>
                    <TableHead className="px-4">{t('directory.columns.name')}</TableHead>
                    <TableHead>{t('directory.columns.position')}</TableHead>
                    {!open && (
                      <TableHead className="px-4">{t('directory.columns.department')}</TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((person) => (
                    <TableRow
                      key={person.employeeId}
                      aria-current={open === person.employeeId ? 'true' : undefined}
                      // The open profile is marked with an accent edge, not a fill.
                      className="aria-[current=true]:shadow-[inset_3px_0_0_var(--primary)]"
                    >
                      <TableCell className="px-4">
                        <div className="flex min-w-0 items-center gap-3">
                          <Avatar
                            name={person.fullName}
                            src={person.avatarUrl}
                            onImageError={onImageError}
                            size="sm"
                            decorative
                          />
                          <Link
                            to="/$company/directory"
                            params={{ company: code }}
                            search={{ ...search, employee: person.employeeId }}
                            replace
                            className="truncate font-medium underline-offset-4 hover:underline"
                          >
                            {person.fullName}
                          </Link>
                        </div>
                      </TableCell>
                      <TableCell className="truncate">
                        {person.primaryPosition?.title ?? '—'}
                        {open && person.department && (
                          <span className="block truncate text-xs text-muted-foreground">
                            {person.department.name}
                          </span>
                        )}
                      </TableCell>
                      {!open && (
                        <TableCell className="truncate px-4">
                          {person.department?.name ?? '—'}
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <List aria-label={t('directory.list')}>
              {items.map((person) => (
                <ListItem
                  key={person.employeeId}
                  leading={
                    <Avatar
                      name={person.fullName}
                      src={person.avatarUrl}
                      onImageError={onImageError}
                      decorative
                    />
                  }
                  title={person.fullName}
                  description={summaryOf(person)}
                  className={open === person.employeeId ? 'bg-primary/10' : undefined}
                  {...(isTablet
                    ? {
                        onClick: () => onSearchChange({ ...search, employee: person.employeeId }),
                      }
                    : {
                        to: '/$company/directory/$employeeId' as const,
                        params: { company: code, employeeId: person.employeeId },
                      })}
                />
              ))}
            </List>
          )}
          {people.hasNextPage && (
            <Button
              type="button"
              variant="outline"
              className="justify-self-center"
              disabled={people.isFetchingNextPage}
              onClick={() => void people.fetchNextPage()}
            >
              {tc('actions.loadMore')}
            </Button>
          )}
        </div>
      )}
    </QueryStates>
  )

  return (
    <>
      <PageHeader title={t('directory.title')} description={t('directory.description')} />
      <div className="mb-4 grid gap-3">
        <div className="flex items-end gap-2 lg:gap-4">
          <div className="grid min-w-0 flex-1 gap-2 lg:max-w-sm">
            <Label htmlFor={searchId} className="sr-only lg:not-sr-only">
              {t('directory.search')}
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
                placeholder={t('directory.searchPlaceholder')}
                value={text}
                onChange={(event) => setText(event.target.value)}
                className="pl-9 lg:pl-8"
              />
            </div>
          </div>
          {!hasFilters ? null : isDesktop ? (
            <div className="grid grid-flow-col auto-cols-[minmax(0,14rem)] items-end gap-4">
              {filterFields(current, apply)}
            </div>
          ) : (
            <FilterSheet
              open={filterOpen}
              onOpenChange={(next) => {
                if (next) setDraft(current)
                setFilterOpen(next)
              }}
              activeCount={chips.length}
              onApply={() => {
                apply(draft)
                setFilterOpen(false)
              }}
              onReset={() => setDraft({ departmentId: '', workLocationId: '' })}
            >
              <div className="grid gap-5">{filterFields(draft, setDraft)}</div>
            </FilterSheet>
          )}
        </div>
        {!isDesktop && <FilterChips chips={chips} />}
      </div>
      {open ? (
        <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
          <div className="min-w-0">{list}</div>
          <aside
            aria-label={t('directory.profile')}
            className="min-w-0 rounded-xl border bg-card p-4 md:sticky md:top-(--sticky-top)"
          >
            <DirectoryProfileView
              key={open}
              employeeId={open}
              code={code}
              variant="panel"
              onClose={() => onSearchChange({ ...search, employee: undefined })}
            />
          </aside>
        </div>
      ) : (
        list
      )}
    </>
  )
}
