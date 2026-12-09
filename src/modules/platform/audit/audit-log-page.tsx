import type { QueryKey } from '@tanstack/react-query'
import { type ReactNode, useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { AuditLogEntry, AuditLogList } from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { useCursorList } from '@/api/use-cursor-list'
import { EmptyState } from '@/components/empty-state'
import { type FilterChip, FilterChips, FilterSheet } from '@/components/filter-sheet'
import { List, ListItem } from '@/components/list'
import { PageHeader } from '@/components/page-header'
import { NoAccessState, QueryStates } from '@/components/query-states'
import { StatusBadge } from '@/components/status-badge'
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
import { formatDate, formatLocale } from '@/lib/format'
import { mediaQueries } from '@/lib/media'
import { useMediaQuery } from '@/lib/use-media-query'
import { cn } from '@/lib/utils'
import { pageHelp } from '@/modules/help/content/page-help'
import { useMe } from '@/modules/iam/session'
import { AuditEntryDetail, type AuditEntrySource } from './audit-entry-detail'
import {
  auditActionIcon,
  auditActionStatus,
  auditActions,
  auditActorName,
  auditEntityTypes,
  auditLabel,
  auditSummary,
} from './audit-labels'
import { displayedRange, rangeQuery, relativeTime, viewerTimeZone } from './audit-range'

/** The filters and the open entry, all in the URL. */
export interface AuditSearch {
  from?: string
  to?: string
  actor?: string
  entityType?: string
  action?: string
  /** Group viewer only: a company ID, or `none` for group-level entries. */
  company?: string
  entry?: string
}

export interface AuditListParams {
  from?: string
  to?: string
  actorUserId?: string
  entityType?: string
  action?: string
  companyId?: string
  limit: number
  cursor?: string
}

/** The company or the group endpoints behind the viewer. */
export interface AuditScope {
  kind: 'company' | 'group'
  listKey: (params: AuditListParams) => QueryKey
  list: (params: AuditListParams, signal: AbortSignal) => Promise<AuditLogList>
  entry: AuditEntrySource
}

interface AuditLogPageProps {
  scope: AuditScope
  /** Whether the user may read this audit log (display only; the API decides). */
  allowed: boolean
  search: AuditSearch
  onSearchChange: (search: AuditSearch) => void
}

const PAGE_SIZE = 30

/**
 * The audit log viewer (PLT-01), for a company (`/$company/settings/audit`) or the group
 * (`/group/audit`): newest first, filters by date range, actor, entity type, action (and company
 * for the group), cursor pagination with infinite scroll, and the entry detail (a full page on
 * mobile and tablet, a side panel on desktop).
 */
export function AuditLogPage({ scope, allowed, search, onSearchChange }: AuditLogPageProps) {
  const { t } = useTranslation('platform')
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const [filterOpen, setFilterOpen] = useState(false)
  const [draft, setDraft] = useState<AuditSearch>(search)
  const group = scope.kind === 'group'
  const title = group ? t('audit.groupTitle') : t('audit.companyTitle')

  const range = rangeQuery(search.from, search.to)
  const params: AuditListParams = {
    from: range.from,
    to: range.to,
    actorUserId: search.actor,
    entityType: search.entityType,
    action: search.action,
    companyId: group ? search.company : undefined,
    limit: PAGE_SIZE,
  }
  const entries = useCursorList({
    queryKey: scope.listKey(params),
    fetchPage: (cursor, signal) => scope.list({ ...params, cursor }, signal),
    enabled: allowed && !range.problem,
  })
  const items = entries.items ?? []
  const apiRangeProblem =
    isApiProblem(entries.error) &&
    (entries.error.code === 'AUDIT_RANGE_INVALID' || entries.error.code === 'AUDIT_RANGE_TOO_LONG')
      ? entries.error.code
      : undefined
  const rangeError =
    range.problem === 'invalid' || apiRangeProblem === 'AUDIT_RANGE_INVALID'
      ? t('audit.filters.rangeInvalid')
      : range.problem === 'tooLong' || apiRangeProblem === 'AUDIT_RANGE_TOO_LONG'
        ? t('audit.filters.rangeTooLong')
        : undefined

  if (!allowed) {
    return (
      <>
        <PageHeader help={group ? undefined : pageHelp.companyAudit} title={title} />
        <NoAccessState />
      </>
    )
  }

  const openEntry = (entry: AuditLogEntry) => onSearchChange({ ...search, entry: entry.id })
  const closeEntry = () => onSearchChange({ ...search, entry: undefined })
  const filterActor = (actor: string) => onSearchChange({ ...search, actor, entry: undefined })
  const selected = items.find((item) => item.id === search.entry)

  const detail = search.entry && (
    <AuditEntryDetail
      key={search.entry}
      source={scope.entry}
      entryId={search.entry}
      initial={selected}
      variant={isDesktop ? 'panel' : 'page'}
      showCompany={group}
      onClose={closeEntry}
      onFilterActor={filterActor}
    />
  )

  // Mobile and tablet: the entry opens as its own full-screen page.
  if (detail && !isDesktop) {
    return (
      <>
        <PageHeader title={title} className="sr-only" />
        {detail}
      </>
    )
  }

  const list = rangeError ? null : (
    <QueryStates
      query={entries}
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
          illustration="search"
          title={t('audit.empty')}
          description={t('audit.emptyDescription')}
        />
      ) : (
        <div className="grid gap-4">
          {isDesktop ? (
            <AuditTable
              items={items}
              showCompany={group}
              selectedId={search.entry}
              onOpen={openEntry}
            />
          ) : (
            <AuditCards items={items} showCompany={group} onOpen={openEntry} />
          )}
          {entries.hasNextPage && (
            <LoadMore
              loading={entries.isFetchingNextPage}
              onLoadMore={() => void entries.fetchNextPage()}
            />
          )}
        </div>
      )}
    </QueryStates>
  )

  return (
    <>
      <PageHeader
        help={group ? undefined : pageHelp.companyAudit}
        title={title}
        description={group ? t('audit.groupDescription') : t('audit.companyDescription')}
      />
      {isDesktop ? (
        <AuditFilterBar
          search={search}
          items={items}
          group={group}
          rangeError={rangeError}
          onChange={(next) => onSearchChange({ ...next, entry: undefined })}
        />
      ) : (
        <div className="mb-4 grid gap-3">
          <div>
            <FilterSheet
              open={filterOpen}
              onOpenChange={(open) => {
                if (open) setDraft(search)
                setFilterOpen(open)
              }}
              activeCount={activeFilterCount(search)}
              onApply={() => {
                onSearchChange({ ...draft, entry: undefined })
                setFilterOpen(false)
              }}
              onReset={() => setDraft({})}
            >
              <AuditFilterFields search={draft} group={group} onChange={setDraft} />
            </FilterSheet>
          </div>
          <AuditChips search={search} items={items} group={group} onChange={onSearchChange} />
          {rangeError && <DateRangeError message={rangeError} />}
        </div>
      )}
      {isDesktop && search.entry ? (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
          <div className="min-w-0">{list}</div>
          <aside className="min-w-0 rounded-xl border bg-card p-4 lg:sticky lg:top-(--sticky-top)">
            {detail}
          </aside>
        </div>
      ) : (
        list
      )}
    </>
  )
}

function activeFilterCount(search: AuditSearch): number {
  return [
    search.from || search.to,
    search.actor,
    search.entityType,
    search.action,
    search.company,
  ].filter(Boolean).length
}

function DateRangeError({ message }: { message: string }) {
  return (
    <p role="alert" className="text-sm font-medium text-destructive">
      {message}
    </p>
  )
}

/** Infinite scroll: loads the next page when the sentinel comes into view; the button is the fallback. */
function LoadMore({ loading, onLoadMore }: { loading: boolean; onLoadMore: () => void }) {
  const { t } = useTranslation()
  const sentinel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = sentinel.current
    if (!element || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver((records) => {
      if (records.some((record) => record.isIntersecting) && !loading) onLoadMore()
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [loading, onLoadMore])
  return (
    <div ref={sentinel} className="flex justify-center">
      <Button type="button" variant="outline" disabled={loading} onClick={onLoadMore}>
        {t('actions.loadMore')}
      </Button>
    </div>
  )
}

interface FieldsProps {
  search: AuditSearch
  group: boolean
  onChange: (search: AuditSearch) => void
}

/** The filter controls, shared by the sheet (mobile) and the bar (desktop). */
function AuditFilterFields({ search, group, onChange }: FieldsProps) {
  const { t } = useTranslation('platform')
  const { t: tc } = useTranslation()
  const me = useMe()
  const ids = { from: useId(), to: useId(), entity: useId(), action: useId(), company: useId() }
  const shown = displayedRange(search.from, search.to)
  const field = (id: string, label: string, control: ReactNode, className?: string) => (
    <div className={cn('grid min-w-0 gap-2', className)}>
      <Label htmlFor={id}>{label}</Label>
      {control}
    </div>
  )

  return (
    <>
      {field(
        ids.from,
        t('audit.filters.from'),
        <Input
          id={ids.from}
          type="date"
          value={shown.from}
          onChange={(event) => onChange({ ...search, from: event.target.value || undefined })}
        />,
      )}
      {field(
        ids.to,
        t('audit.filters.to'),
        <Input
          id={ids.to}
          type="date"
          value={shown.to}
          onChange={(event) => onChange({ ...search, to: event.target.value || undefined })}
        />,
      )}
      {field(
        ids.entity,
        t('audit.filters.entityType'),
        <NativeSelect
          id={ids.entity}
          value={search.entityType ?? ''}
          onChange={(event) => onChange({ ...search, entityType: event.target.value || undefined })}
        >
          <NativeSelectOption value="">{tc('filters.all')}</NativeSelectOption>
          {auditEntityTypes.map((type) => (
            <NativeSelectOption key={type} value={type}>
              {auditLabel(t, 'entityLabel', type)}
            </NativeSelectOption>
          ))}
        </NativeSelect>,
      )}
      {field(
        ids.action,
        t('audit.filters.action'),
        <NativeSelect
          id={ids.action}
          value={search.action ?? ''}
          onChange={(event) => onChange({ ...search, action: event.target.value || undefined })}
        >
          <NativeSelectOption value="">{tc('filters.all')}</NativeSelectOption>
          {auditActions.map((action) => (
            <NativeSelectOption key={action} value={action}>
              {auditLabel(t, 'action', action)}
            </NativeSelectOption>
          ))}
        </NativeSelect>,
      )}
      {group &&
        field(
          ids.company,
          t('audit.filters.company'),
          <NativeSelect
            id={ids.company}
            value={search.company ?? ''}
            onChange={(event) => onChange({ ...search, company: event.target.value || undefined })}
          >
            <NativeSelectOption value="">{tc('filters.all')}</NativeSelectOption>
            <NativeSelectOption value="none">{t('audit.groupLevel')}</NativeSelectOption>
            {(me?.companies ?? []).map((company) => (
              <NativeSelectOption key={company.id} value={company.id}>
                {company.code} · {company.displayName}
              </NativeSelectOption>
            ))}
          </NativeSelect>,
        )}
    </>
  )
}

/** Desktop: the filters inline above the table. */
function AuditFilterBar({
  search,
  items,
  group,
  rangeError,
  onChange,
}: FieldsProps & { items: AuditLogEntry[]; rangeError?: string }) {
  const { t } = useTranslation('platform')
  return (
    <div className="mb-4 grid gap-2">
      <div
        className={cn(
          'grid items-end gap-3',
          group
            ? 'lg:grid-cols-[repeat(5,minmax(0,1fr))_auto]'
            : 'lg:grid-cols-[repeat(4,minmax(0,1fr))_auto]',
        )}
      >
        <AuditFilterFields search={search} group={group} onChange={onChange} />
        <Button
          type="button"
          variant="ghost"
          disabled={activeFilterCount(search) === 0}
          onClick={() => onChange({})}
        >
          {t('audit.filters.reset')}
        </Button>
      </div>
      {rangeError ? (
        <DateRangeError message={rangeError} />
      ) : (
        <p className="text-xs text-muted-foreground">{t('audit.filters.rangeHint')}</p>
      )}
      {/* The actor filter has no control of its own: it is set from an entry's detail. */}
      {search.actor && (
        <AuditChips
          search={{ actor: search.actor }}
          items={items}
          group={group}
          onChange={(next) => onChange({ ...search, actor: next.actor })}
        />
      )}
    </div>
  )
}

/** Mobile: the active filters as chips under the filter button. */
function AuditChips({
  search,
  items,
  group,
  onChange,
}: {
  search: AuditSearch
  items: AuditLogEntry[]
  group: boolean
  onChange: (search: AuditSearch) => void
}) {
  const { t, i18n } = useTranslation('platform')
  const me = useMe()
  const language = i18n.resolvedLanguage ?? 'id'
  const chips: FilterChip[] = []
  if (search.from || search.to) {
    const shown = displayedRange(search.from, search.to)
    chips.push({
      id: 'range',
      label: t('audit.filters.rangeChip', {
        from: formatDate(`${shown.from}T12:00:00`, language),
        to: formatDate(`${shown.to}T12:00:00`, language),
      }),
      onRemove: () => onChange({ ...search, from: undefined, to: undefined }),
    })
  }
  if (search.actor) {
    const actor = items.find((item) => item.actor?.id === search.actor)?.actor?.fullName
    chips.push({
      id: 'actor',
      label: t('audit.filters.actorChip', { name: actor ?? '…' }),
      onRemove: () => onChange({ ...search, actor: undefined }),
    })
  }
  if (search.entityType) {
    chips.push({
      id: 'entity',
      label: t('audit.filters.entityChip', {
        value: auditLabel(t, 'entityLabel', search.entityType),
      }),
      onRemove: () => onChange({ ...search, entityType: undefined }),
    })
  }
  if (search.action) {
    chips.push({
      id: 'action',
      label: t('audit.filters.actionChip', { value: auditLabel(t, 'action', search.action) }),
      onRemove: () => onChange({ ...search, action: undefined }),
    })
  }
  if (group && search.company) {
    const company =
      search.company === 'none'
        ? t('audit.groupLevel')
        : (me?.companies.find((candidate) => candidate.id === search.company)?.code ??
          search.company)
    chips.push({
      id: 'company',
      label: t('audit.filters.companyChip', { value: company }),
      onRemove: () => onChange({ ...search, company: undefined }),
    })
  }
  return <FilterChips chips={chips} />
}

interface CollectionProps {
  items: AuditLogEntry[]
  showCompany: boolean
  onOpen: (entry: AuditLogEntry) => void
}

/** Mobile and tablet: cards with the action icon, the summary, the relative time and a badge. */
function AuditCards({ items, showCompany, onOpen }: CollectionProps) {
  const { t, i18n } = useTranslation('platform')
  const locale = formatLocale(i18n.resolvedLanguage ?? 'id')
  return (
    <List aria-label={t('audit.list')}>
      {items.map((entry) => {
        const Icon = auditActionIcon(entry.action)
        const when = relativeTime(entry.occurredAt, locale)
        const where = showCompany ? (entry.company?.code ?? t('audit.groupLevel')) : undefined
        return (
          <ListItem
            key={entry.id}
            leading={<Icon aria-hidden="true" />}
            title={auditSummary(t, entry)}
            wrapTitle
            description={where ? `${when} · ${where}` : when}
            trailing={
              <StatusBadge status={auditActionStatus(entry.action)}>
                {auditLabel(t, 'action', entry.action)}
              </StatusBadge>
            }
            onClick={() => onOpen(entry)}
          />
        )
      })}
    </List>
  )
}

/** Desktop: time, actor, action, entity, (company) and IP; a row opens the side panel. */
function AuditTable({
  items,
  showCompany,
  selectedId,
  onOpen,
}: CollectionProps & { selectedId?: string }) {
  const { t, i18n } = useTranslation('platform')
  const locale = formatLocale(i18n.resolvedLanguage ?? 'id')
  const zone = viewerTimeZone(locale)
  const time = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' })

  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <Table className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead className="w-36 px-4">
              {t('audit.columns.time', { zone: zone.short })}
            </TableHead>
            <TableHead>{t('audit.columns.actor')}</TableHead>
            <TableHead className="w-36">{t('audit.columns.action')}</TableHead>
            <TableHead>{t('audit.columns.entity')}</TableHead>
            {showCompany && <TableHead className="w-24">{t('audit.columns.company')}</TableHead>}
            {/* Beside the open entry the IP is in the panel: the column makes room. */}
            {!selectedId && <TableHead className="w-28 px-4">{t('audit.columns.ip')}</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((entry) => (
            <TableRow
              key={entry.id}
              aria-current={entry.id === selectedId ? 'true' : undefined}
              // The open entry is marked with an accent edge, not a fill: badges keep their contrast.
              className="cursor-pointer aria-[current=true]:shadow-[inset_3px_0_0_var(--primary)]"
              onClick={() => onOpen(entry)}
            >
              <TableCell className="px-4 tabular-nums">
                {/* The real control for keyboard and screen-reader users. */}
                <button
                  type="button"
                  className="text-left hover:underline"
                  onClick={(event) => {
                    event.stopPropagation()
                    onOpen(entry)
                  }}
                >
                  {time.format(new Date(entry.occurredAt))}
                  <span className="sr-only">: {auditSummary(t, entry)}</span>
                </button>
              </TableCell>
              <TableCell className="truncate font-medium">{auditActorName(t, entry)}</TableCell>
              <TableCell>
                <StatusBadge status={auditActionStatus(entry.action)}>
                  {auditLabel(t, 'action', entry.action)}
                </StatusBadge>
              </TableCell>
              <TableCell className="truncate">
                {auditLabel(t, 'entityLabel', entry.entityType)}
              </TableCell>
              {showCompany && (
                <TableCell className="truncate text-muted-foreground">
                  {entry.company?.code ?? t('audit.groupLevel')}
                </TableCell>
              )}
              {!selectedId && (
                <TableCell className="truncate px-4 font-mono text-xs text-muted-foreground">
                  {entry.ip ?? '—'}
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
