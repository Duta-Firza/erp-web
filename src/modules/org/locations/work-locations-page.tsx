import { ArchiveIcon, MapPinIcon, PencilIcon, PlusIcon, SearchIcon } from 'lucide-react'
import { useEffect, useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useGetCompany } from '@/api/generated/endpoints/company/company'
import {
  getListWorkLocationsQueryKey,
  listWorkLocations,
} from '@/api/generated/endpoints/work-locations/work-locations'
import type { MeCompany, WorkLocation } from '@/api/generated/model'
import { useCursorList } from '@/api/use-cursor-list'
import { useActiveCompany } from '@/app/navigation'
import { EmptyState } from '@/components/empty-state'
import { FilterChips, FilterSheet } from '@/components/filter-sheet'
import { List, ListItem } from '@/components/list'
import { LocationMap, type MapCircle } from '@/components/map'
import { PageHeader } from '@/components/page-header'
import { NoAccessState, QueryStates } from '@/components/query-states'
import { SegmentedControl } from '@/components/segmented-control'
import { StatusBadge } from '@/components/status-badge'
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
import { pageHelp } from '@/modules/help/content/page-help'
import { useCan } from '@/modules/iam/permissions'
import { LocationFormDialog } from './location-form-dialog'

export interface WorkLocationsSearch {
  q?: string
  /** `all` includes archived locations. */
  status?: 'all'
}

interface WorkLocationsPageProps {
  search: WorkLocationsSearch
  onSearchChange: (search: WorkLocationsSearch) => void
}

const PAGE_SIZE = 50

/** Work locations (ORG-04): the company's offices and sites with their map pin and radius. */
export function WorkLocationsPage(props: WorkLocationsPageProps) {
  const { t } = useTranslation('org')
  const company = useActiveCompany()
  const can = useCan()

  if (!company || !can('org.work_location.read', company.id)) {
    return (
      <>
        <PageHeader help={pageHelp.workLocations} title={t('locations.title')} />
        <NoAccessState />
      </>
    )
  }
  return <WorkLocations company={company} {...props} />
}

type Editing = { mode: 'create' } | { mode: 'edit'; location: WorkLocation }

function WorkLocations({
  company,
  search,
  onSearchChange,
}: WorkLocationsPageProps & { company: MeCompany }) {
  const { t } = useTranslation('org')
  const { t: tc } = useTranslation()
  const can = useCan()
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const searchId = useId()
  const statusId = useId()
  const canManage = can('org.work_location.manage', company.id)
  const companyProfile = useGetCompany()
  const [editing, setEditing] = useState<Editing>()
  const [filterOpen, setFilterOpen] = useState(false)
  const [draftStatus, setDraftStatus] = useState<'active' | 'all'>(search.status ?? 'active')
  const [text, setText] = useState(search.q ?? '')
  const debouncedText = useDebouncedValue(text.trim())

  useEffect(() => {
    if ((search.q ?? '') !== debouncedText) {
      onSearchChange({ ...search, q: debouncedText || undefined })
    }
  }, [debouncedText, search, onSearchChange])

  const params = {
    query: search.q,
    includeArchived: search.status === 'all' ? ('true' as const) : undefined,
    limit: PAGE_SIZE,
  }
  const locations = useCursorList({
    queryKey: getListWorkLocationsQueryKey(params),
    fetchPage: (cursor, signal) => listWorkLocations({ ...params, cursor }, { signal }),
  })
  const items = locations.items ?? []
  const filtered = Boolean(search.q || search.status)
  const circles = useMemo<MapCircle[]>(
    () =>
      (locations.items ?? [])
        .filter((location) => !location.archivedAt)
        .map((location) => ({
          id: location.id,
          latitude: location.latitude,
          longitude: location.longitude,
          radiusM: location.radiusM,
          label: location.name,
        })),
    [locations.items],
  )

  const setStatus = (status: 'active' | 'all') =>
    onSearchChange({ ...search, status: status === 'all' ? 'all' : undefined })
  const statusOptions = [
    { value: 'active' as const, label: t('locations.statusActive') },
    { value: 'all' as const, label: t('locations.statusAll') },
  ]
  const addButton = canManage && (
    <Button type="button" onClick={() => setEditing({ mode: 'create' })}>
      <PlusIcon aria-hidden="true" />
      {t('locations.add')}
    </Button>
  )
  const open = (location: WorkLocation) => setEditing({ mode: 'edit', location })

  return (
    <>
      <PageHeader
        help={pageHelp.workLocations}
        title={t('locations.title')}
        description={t('locations.description')}
        actions={isDesktop ? addButton : undefined}
      />
      {!canManage && (
        <p className="mb-4 rounded-lg bg-info/12 px-3 py-2.5 text-sm font-medium text-info">
          {t('locations.readOnly')}
        </p>
      )}

      <div className="mb-4 grid gap-3">
        <div className="flex items-end gap-2">
          <div className="grid min-w-0 flex-1 gap-2 lg:max-w-sm">
            <Label htmlFor={searchId} className="sr-only lg:not-sr-only">
              {t('locations.search')}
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
                placeholder={t('locations.searchPlaceholder')}
                value={text}
                onChange={(event) => setText(event.target.value)}
                className="pl-9 lg:pl-8"
              />
            </div>
          </div>
          {isDesktop ? (
            <div className="grid w-56 gap-2">
              <Label htmlFor={statusId}>{t('locations.status')}</Label>
              <NativeSelect
                id={statusId}
                value={search.status ?? 'active'}
                onChange={(event) => setStatus(event.target.value as 'active' | 'all')}
              >
                {statusOptions.map((option) => (
                  <NativeSelectOption key={option.value} value={option.value}>
                    {option.label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
          ) : (
            <FilterSheet
              open={filterOpen}
              onOpenChange={(next) => {
                if (next) setDraftStatus(search.status ?? 'active')
                setFilterOpen(next)
              }}
              activeCount={search.status ? 1 : 0}
              onApply={() => {
                setStatus(draftStatus)
                setFilterOpen(false)
              }}
              onReset={() => setDraftStatus('active')}
            >
              <SegmentedControl
                label={t('locations.status')}
                value={draftStatus}
                onValueChange={setDraftStatus}
                options={statusOptions}
              />
            </FilterSheet>
          )}
        </div>
        {!isDesktop && (
          <FilterChips
            chips={
              search.status
                ? [
                    {
                      id: 'status',
                      label: t('locations.statusAll'),
                      onRemove: () => setStatus('active'),
                    },
                  ]
                : []
            }
          />
        )}
      </div>

      <QueryStates
        query={locations}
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
            title={filtered ? t('locations.noResults') : t('locations.empty')}
            description={filtered ? tc('states.searchHint') : t('locations.emptyDescription')}
            action={
              !filtered && canManage && isDesktop ? (
                <Button type="button" onClick={() => setEditing({ mode: 'create' })}>
                  <PlusIcon aria-hidden="true" />
                  {t('locations.add')}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="grid gap-4">
            {isDesktop ? (
              <>
                {circles.length > 0 && (
                  <LocationMap label={t('locations.overviewMap')} circles={circles} />
                )}
                <LocationsTable items={items} canManage={canManage} onOpen={open} />
              </>
            ) : (
              <List aria-label={t('locations.list')}>
                {items.map((location) => (
                  <ListItem
                    key={location.id}
                    leading={<MapPinIcon />}
                    title={location.name}
                    description={[
                      location.code,
                      t('locations.radiusValue', { meters: location.radiusM }),
                      location.address,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                    trailing={location.archivedAt ? <ArchivedBadge /> : undefined}
                    onClick={() => open(location)}
                  />
                ))}
              </List>
            )}
            {locations.hasNextPage && (
              <Button
                type="button"
                variant="outline"
                className="justify-self-center"
                disabled={locations.isFetchingNextPage}
                onClick={() => void locations.fetchNextPage()}
              >
                {tc('actions.loadMore')}
              </Button>
            )}
          </div>
        )}
      </QueryStates>
      {!isDesktop && addButton && <StickyActionBar>{addButton}</StickyActionBar>}

      <LocationFormDialog
        open={editing !== undefined}
        onOpenChange={(next) => {
          if (!next) setEditing(undefined)
        }}
        location={editing?.mode === 'edit' ? editing.location : undefined}
        companyTimezone={companyProfile.data?.defaultTimezone ?? 'Asia/Jakarta'}
        readOnly={!canManage}
      />
    </>
  )
}

function ArchivedBadge() {
  const { t } = useTranslation('org')
  return (
    <StatusBadge status="neutral" icon={ArchiveIcon}>
      {t('locations.archivedBadge')}
    </StatusBadge>
  )
}

interface LocationsTableProps {
  items: WorkLocation[]
  canManage: boolean
  onOpen: (location: WorkLocation) => void
}

/** Desktop: name, code, address, radius and timezone, with Ubah (or Lihat) per row. */
function LocationsTable({ items, canManage, onOpen }: LocationsTableProps) {
  const { t } = useTranslation('org')
  const { t: tc } = useTranslation()
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <Table className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead className="px-4">{t('locations.columns.name')}</TableHead>
            <TableHead className="w-36">{t('locations.columns.code')}</TableHead>
            <TableHead>{t('locations.columns.address')}</TableHead>
            <TableHead className="w-28 text-right">{t('locations.columns.radius')}</TableHead>
            <TableHead className="w-24">{t('locations.columns.timezone')}</TableHead>
            <TableHead className="w-32 px-4 text-right">
              <span className="sr-only">{t('locations.columns.actions')}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((location) => (
            <TableRow key={location.id}>
              <TableCell className="px-4">
                <div className="flex min-w-0 flex-col items-start gap-1">
                  <span className="max-w-full truncate font-medium">{location.name}</span>
                  {location.archivedAt && <ArchivedBadge />}
                </div>
              </TableCell>
              <TableCell className="truncate font-mono">{location.code}</TableCell>
              <TableCell className="truncate text-muted-foreground">
                {location.address ?? '—'}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {t('locations.radiusValue', { meters: location.radiusM })}
              </TableCell>
              <TableCell>{tc(`timezonesShort.${location.timezone}`)}</TableCell>
              <TableCell className="px-4 text-right">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label={
                    canManage
                      ? t('locations.editLabel', { name: location.name })
                      : t('locations.viewLabel', { name: location.name })
                  }
                  onClick={() => onOpen(location)}
                >
                  {canManage && <PencilIcon aria-hidden="true" />}
                  {canManage ? tc('actions.edit') : t('locations.view')}
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
