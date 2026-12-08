import {
  ArchiveIcon,
  BriefcaseIcon,
  LayersIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
} from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useListJobLevels } from '@/api/generated/endpoints/job-levels/job-levels'
import {
  getListPositionsQueryKey,
  listPositions,
} from '@/api/generated/endpoints/positions/positions'
import type { JobLevel, MeCompany, Position } from '@/api/generated/model'
import { useCursorList } from '@/api/use-cursor-list'
import { useActiveCompany } from '@/app/navigation'
import { EmptyState } from '@/components/empty-state'
import { List, ListItem } from '@/components/list'
import { PageHeader } from '@/components/page-header'
import { NoAccessState, QueryStates } from '@/components/query-states'
import { SegmentedControl } from '@/components/segmented-control'
import { StatusBadge } from '@/components/status-badge'
import { StickyActionBar } from '@/components/sticky-action-bar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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
import { JobLevelFormDialog } from './job-level-form-dialog'
import { PositionFormDialog } from './position-form-dialog'

export type PositionsTab = 'positions' | 'levels'

export interface PositionsSearch {
  /** The job levels list; positions when missing. */
  tab?: 'levels'
  q?: string
  /** `all` includes archived positions and levels. */
  status?: 'all'
}

interface PositionsPageProps {
  search: PositionsSearch
  onSearchChange: (search: PositionsSearch) => void
}

const PAGE_SIZE = 50

/** Positions and job levels (ORG-06), switched with a segmented control. */
export function PositionsPage(props: PositionsPageProps) {
  const { t } = useTranslation('org')
  const company = useActiveCompany()
  const can = useCan()
  if (!company || !can('org.position.read', company.id)) {
    return (
      <>
        <PageHeader help={pageHelp.positions} title={t('positions.title')} />
        <NoAccessState />
      </>
    )
  }
  return <Positions company={company} {...props} />
}

type Editing<T> = { item?: T } | undefined

function ArchivedBadge() {
  const { t } = useTranslation('org')
  return (
    <StatusBadge status="neutral" icon={ArchiveIcon}>
      {t('masterData.archivedBadge')}
    </StatusBadge>
  )
}

function Positions({
  company,
  search,
  onSearchChange,
}: PositionsPageProps & { company: MeCompany }) {
  const { t } = useTranslation('org')
  const can = useCan()
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const canManage = can('org.position.manage', company.id)
  const tab: PositionsTab = search.tab === 'levels' ? 'levels' : 'positions'
  const [editingPosition, setEditingPosition] = useState<Editing<Position>>()
  const [editingLevel, setEditingLevel] = useState<Editing<JobLevel>>()

  const addButton = canManage && (
    <Button
      type="button"
      onClick={() => (tab === 'levels' ? setEditingLevel({}) : setEditingPosition({}))}
    >
      <PlusIcon aria-hidden="true" />
      {tab === 'levels' ? t('jobLevels.add') : t('positions.add')}
    </Button>
  )

  return (
    <>
      <PageHeader
        help={pageHelp.positions}
        title={t('positions.title')}
        description={t('positions.description')}
        actions={isDesktop ? addButton : undefined}
      />
      {!canManage && (
        <p className="mb-4 rounded-lg bg-info/12 px-3 py-2.5 text-sm font-medium text-info">
          {t('positions.readOnly')}
        </p>
      )}
      <div className="mb-4 grid gap-4 md:flex md:flex-wrap md:items-end md:justify-between">
        <SegmentedControl
          label={t('positions.view')}
          value={tab}
          onValueChange={(next) =>
            onSearchChange({ ...search, tab: next === 'levels' ? 'levels' : undefined })
          }
          options={[
            { value: 'positions', label: t('positions.tabPositions'), icon: BriefcaseIcon },
            { value: 'levels', label: t('positions.tabLevels'), icon: LayersIcon },
          ]}
        />
        <SegmentedControl
          label={t('masterData.status')}
          value={search.status ?? 'active'}
          onValueChange={(status) =>
            onSearchChange({ ...search, status: status === 'all' ? 'all' : undefined })
          }
          options={[
            { value: 'active', label: t('masterData.statusActive') },
            { value: 'all', label: t('masterData.statusAll') },
          ]}
        />
      </div>

      {tab === 'positions' ? (
        <PositionsList
          search={search}
          onSearchChange={onSearchChange}
          canManage={canManage}
          isDesktop={isDesktop}
          onOpen={(position) => setEditingPosition({ item: position })}
          onAdd={() => setEditingPosition({})}
        />
      ) : (
        <LevelsList
          includeArchived={search.status === 'all'}
          canManage={canManage}
          isDesktop={isDesktop}
          onOpen={(level) => setEditingLevel({ item: level })}
          onAdd={() => setEditingLevel({})}
        />
      )}
      {!isDesktop && addButton && <StickyActionBar>{addButton}</StickyActionBar>}

      <PositionFormDialog
        open={editingPosition !== undefined}
        onOpenChange={(open) => {
          if (!open) setEditingPosition(undefined)
        }}
        position={editingPosition?.item}
        readOnly={!canManage}
      />
      <JobLevelFormDialog
        open={editingLevel !== undefined}
        onOpenChange={(open) => {
          if (!open) setEditingLevel(undefined)
        }}
        jobLevel={editingLevel?.item}
        readOnly={!canManage}
      />
    </>
  )
}

interface PositionsListProps extends PositionsPageProps {
  canManage: boolean
  isDesktop: boolean
  onOpen: (position: Position) => void
  onAdd: () => void
}

function PositionsList({
  search,
  onSearchChange,
  canManage,
  isDesktop,
  onOpen,
  onAdd,
}: PositionsListProps) {
  const { t } = useTranslation('org')
  const { t: tc } = useTranslation()
  const searchId = useId()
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
  const positions = useCursorList({
    queryKey: getListPositionsQueryKey(params),
    fetchPage: (cursor, signal) => listPositions({ ...params, cursor }, { signal }),
  })
  const items = positions.items ?? []
  const meta = (position: Position) =>
    [position.code, position.department?.name, position.jobLevel?.name].filter(Boolean).join(' · ')

  return (
    <div className="grid gap-4">
      <div className="grid gap-2 lg:max-w-sm">
        <Label htmlFor={searchId} className="sr-only lg:not-sr-only">
          {t('positions.search')}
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
            placeholder={t('positions.searchPlaceholder')}
            value={text}
            onChange={(event) => setText(event.target.value)}
            className="pl-9 lg:pl-8"
          />
        </div>
      </div>
      <QueryStates query={positions} loading={<ListSkeleton />}>
        {items.length === 0 ? (
          <EmptyState
            illustration={search.q ? 'search' : 'empty'}
            title={search.q ? t('positions.noResults') : t('positions.empty')}
            description={search.q ? tc('states.searchHint') : t('positions.emptyDescription')}
            action={
              !search.q && canManage && isDesktop ? (
                <Button type="button" onClick={onAdd}>
                  <PlusIcon aria-hidden="true" />
                  {t('positions.add')}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="grid gap-4">
            {isDesktop ? (
              <div className="overflow-hidden rounded-xl border bg-card">
                <Table className="table-fixed">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="px-4">{t('positions.columns.title')}</TableHead>
                      <TableHead className="w-36">{t('masterData.code')}</TableHead>
                      <TableHead>{t('positions.columns.department')}</TableHead>
                      <TableHead className="w-48">{t('positions.columns.jobLevel')}</TableHead>
                      <TableHead className="w-32 px-4 text-right">
                        <span className="sr-only">{t('masterData.actions')}</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((position) => (
                      <TableRow key={position.id}>
                        <TableCell className="px-4">
                          <div className="flex min-w-0 flex-col items-start gap-1">
                            <span className="max-w-full truncate font-medium">
                              {position.title}
                            </span>
                            {position.archivedAt && <ArchivedBadge />}
                          </div>
                        </TableCell>
                        <TableCell className="truncate font-mono">{position.code}</TableCell>
                        <TableCell className="truncate">
                          {position.department?.name ?? '—'}
                        </TableCell>
                        <TableCell className="truncate">{position.jobLevel?.name ?? '—'}</TableCell>
                        <TableCell className="px-4 text-right">
                          <RowButton
                            canManage={canManage}
                            name={position.title}
                            onClick={() => onOpen(position)}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <List aria-label={t('positions.list')}>
                {items.map((position) => (
                  <ListItem
                    key={position.id}
                    leading={<BriefcaseIcon />}
                    title={position.title}
                    description={meta(position)}
                    trailing={position.archivedAt ? <ArchivedBadge /> : undefined}
                    onClick={() => onOpen(position)}
                  />
                ))}
              </List>
            )}
            {positions.hasNextPage && (
              <Button
                type="button"
                variant="outline"
                className="justify-self-center"
                disabled={positions.isFetchingNextPage}
                onClick={() => void positions.fetchNextPage()}
              >
                {tc('actions.loadMore')}
              </Button>
            )}
          </div>
        )}
      </QueryStates>
    </div>
  )
}

function RowButton({
  canManage,
  name,
  onClick,
}: {
  canManage: boolean
  name: string
  onClick: () => void
}) {
  const { t } = useTranslation('org')
  const { t: tc } = useTranslation()
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      aria-label={
        canManage ? t('masterData.editLabel', { name }) : t('masterData.viewLabel', { name })
      }
      onClick={onClick}
    >
      {canManage && <PencilIcon aria-hidden="true" />}
      {canManage ? tc('actions.edit') : t('masterData.view')}
    </Button>
  )
}

function ListSkeleton() {
  return (
    <div className="grid gap-2" aria-busy="true">
      <Skeleton className="h-16 w-full rounded-xl" />
      <Skeleton className="h-16 w-full rounded-xl" />
      <Skeleton className="h-16 w-full rounded-xl" />
    </div>
  )
}

interface LevelsListProps {
  includeArchived: boolean
  canManage: boolean
  isDesktop: boolean
  onOpen: (level: JobLevel) => void
  onAdd: () => void
}

/** Job levels, most senior first (higher rank = more senior). */
function LevelsList({ includeArchived, canManage, isDesktop, onOpen, onAdd }: LevelsListProps) {
  const { t } = useTranslation('org')
  const levels = useListJobLevels(includeArchived ? { includeArchived: 'true' } : {})
  const items = [...(levels.data?.data ?? [])].sort((a, b) => b.rank - a.rank)

  return (
    <QueryStates query={levels} loading={<ListSkeleton />}>
      {items.length === 0 ? (
        <EmptyState
          illustration="empty"
          title={t('jobLevels.empty')}
          description={t('jobLevels.emptyDescription')}
          action={
            canManage && isDesktop ? (
              <Button type="button" onClick={onAdd}>
                <PlusIcon aria-hidden="true" />
                {t('jobLevels.add')}
              </Button>
            ) : undefined
          }
        />
      ) : isDesktop ? (
        <div className="overflow-hidden rounded-xl border bg-card">
          <Table className="table-fixed">
            <TableHeader>
              <TableRow>
                <TableHead className="w-32 px-4 text-right">
                  {t('jobLevels.columns.rank')}
                </TableHead>
                <TableHead>{t('jobLevels.columns.name')}</TableHead>
                <TableHead className="w-32 px-4 text-right">
                  <span className="sr-only">{t('masterData.actions')}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((level) => (
                <TableRow key={level.id}>
                  <TableCell className="px-4 text-right tabular-nums">{level.rank}</TableCell>
                  <TableCell>
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className="truncate font-medium">{level.name}</span>
                      {level.archivedAt && <ArchivedBadge />}
                    </div>
                  </TableCell>
                  <TableCell className="px-4 text-right">
                    <RowButton
                      canManage={canManage}
                      name={level.name}
                      onClick={() => onOpen(level)}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <List aria-label={t('jobLevels.list')}>
          {items.map((level) => (
            <ListItem
              key={level.id}
              leading={<span className="text-sm font-semibold tabular-nums">{level.rank}</span>}
              title={level.name}
              description={t('jobLevels.rankValue', { rank: level.rank })}
              trailing={level.archivedAt ? <ArchivedBadge /> : undefined}
              onClick={() => onOpen(level)}
            />
          ))}
        </List>
      )}
    </QueryStates>
  )
}
