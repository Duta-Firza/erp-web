import { Link } from '@tanstack/react-router'
import { CheckIcon, SearchIcon } from 'lucide-react'
import { lazy, Suspense, useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  getListApprovalsQueryKey,
  listApprovals,
} from '@/api/generated/endpoints/approvals/approvals'
import {
  type ApprovalListItem,
  type ApprovalRequestType,
  type ApprovalStatus,
  ListApprovalsNeedsAssignment,
} from '@/api/generated/model'
import { useCursorList } from '@/api/use-cursor-list'
import { useActiveCompany } from '@/app/navigation'
import { EmptyState } from '@/components/empty-state'
import { FilterSheet } from '@/components/filter-sheet'
import { LoadMore } from '@/components/load-more'
import { QueryStates } from '@/components/query-states'
import { SelectionBar } from '@/components/selection-bar'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatDayRange, useFormat } from '@/lib/format'
import { mediaQueries } from '@/lib/media'
import { useDebouncedValue } from '@/lib/use-debounced-value'
import { useMediaQuery } from '@/lib/use-media-query'
import { useOnlineStatus } from '@/lib/use-online-status'
import { cn } from '@/lib/utils'
import { EmployeePickerField, type PickedEmployee } from '@/modules/people/employee-picker'
import { PushPromptCard } from '@/modules/platform/notifications/push-cards'
import { ApprovalStatusBadge } from '../approval-status'
import { decisionSummary } from '../detail/decision-summary'
import { useDecision } from '../detail/use-decision'
import { requestTypeLabel } from '../labels'
import { useApprovalsSummary } from '../use-approvals-summary'
import { ApprovalCard, waitingForLine, waitingTime } from './approval-card'
import { BULK_MAX } from './bulk'
import { inboxList } from './inbox-queries'
import { TypeChips } from './type-chips'

/*
 * Code the first screen does not show loads on use (OPS-08): the detail panel beside the list
 * (tablet and desktop, once an item is open; it preloads when the pointer or focus enters the list)
 * and the bulk approval dialog.
 */
const loadDetail = () => import('../detail/approval-detail-page')
const ApprovalDetailView = lazy(() =>
  loadDetail().then((module) => ({ default: module.ApprovalDetailView })),
)
const BulkApproveDialog = lazy(() =>
  import('./bulk-approve-dialog').then((module) => ({ default: module.BulkApproveDialog })),
)

export type InboxView = 'pending' | 'decided' | 'all'

export interface InboxSearch {
  type?: ApprovalRequestType
  /** Requester name (Menunggu, Riwayat). */
  q?: string
  /** The request open beside the list (tablet, desktop). */
  instance?: string
  /** "Semua" filters. */
  status?: ApprovalStatus
  requester?: string
  overdue?: true
  unassigned?: true
}

const PAGE_SIZE = 20
const STATUSES: readonly ApprovalStatus[] = ['pending', 'approved', 'rejected', 'cancelled']

interface ApprovalsInboxProps {
  view: InboxView
  search: InboxSearch
  onSearchChange: (search: InboxSearch) => void
}

function useInboxList(view: InboxView, search: InboxSearch, q: string | undefined) {
  const allParams = {
    requestType: search.type,
    status: search.status,
    requesterEmployeeId: search.requester,
    waitingDays: search.overdue ? 3 : undefined,
    needsAssignment: search.unassigned ? ListApprovalsNeedsAssignment.true : undefined,
    limit: PAGE_SIZE,
  }
  return useCursorList<ApprovalListItem>(
    view === 'all'
      ? {
          queryKey: getListApprovalsQueryKey(allParams),
          fetchPage: (cursor, signal) => listApprovals({ ...allParams, cursor }, { signal }),
        }
      : inboxList(view, search.type, q),
  )
}

/**
 * "Persetujuan" (`/$company/approvals`, APR-02): "Menunggu" (the steps waiting for me, oldest
 * first), "Riwayat" (my decisions, newest first) and "Semua" (every request, for
 * `approvals.request.read`). Cards with "Tolak" and "Setujui" on phones, a list/detail split on
 * tablets, and a table with bulk approval and a side panel on desktop.
 */
export function ApprovalsInbox({ view, search, onSearchChange }: ApprovalsInboxProps) {
  const { t, i18n } = useTranslation('approvals')
  const language = i18n.resolvedLanguage ?? 'id'
  const company = useActiveCompany()
  const format = useFormat()
  const online = useOnlineStatus()
  const isTablet = useMediaQuery(mediaQueries.md)
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const searchId = useId()
  const [query, setQuery] = useState(search.q ?? '')
  const debounced = useDebouncedValue(query.trim())
  const list = useInboxList(view, search, view === 'all' ? undefined : search.q)
  const summary = useApprovalsSummary(view === 'pending' && Boolean(company))
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [bulkOpen, setBulkOpen] = useState(false)
  // Mounted on first use and kept, so the dialog can animate out.
  const [bulkMounted, setBulkMounted] = useState(false)
  const decision = useDecision({
    onDecided: (id) => {
      if (search.instance === id) onSearchChange({ ...search, instance: undefined })
    },
  })
  const code = company?.code.toLowerCase() ?? ''
  const items = list.items ?? []
  const open = isTablet ? search.instance : undefined

  // The search box writes the URL a moment after typing stops.
  useEffect(() => {
    if (view === 'all') return
    if ((search.q ?? '') !== debounced) onSearchChange({ ...search, q: debounced || undefined })
  }, [debounced, view, search, onSearchChange])
  // A new filter starts a new selection.
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset on filter changes only
  useEffect(() => setSelected(new Set()), [view, search.type, search.q])

  const counts =
    view === 'pending' && summary.data
      ? new Map(summary.data.byType.map((entry) => [entry.requestType, entry.count]))
      : undefined
  const decide = (item: ApprovalListItem, mode: 'approve' | 'reject') =>
    decision.open({
      id: item.id,
      step: item.step ?? 1,
      summary: decisionSummary(item, language),
      mode,
    })
  const openItem = (item: ApprovalListItem) =>
    isTablet
      ? { onClick: () => onSearchChange({ ...search, instance: item.id }) }
      : {
          to: '/$company/approvals/$instanceId' as const,
          params: { company: code, instanceId: item.id },
        }
  const selectable = isDesktop && view === 'pending'
  const toggle = (id: string, checked: boolean) =>
    setSelected((previous) => {
      const next = new Set(previous)
      if (checked && next.size < BULK_MAX) next.add(id)
      else next.delete(id)
      return next
    })

  // A search or filter with no hits shows BILO searching; otherwise each view says why it is
  // empty: nothing waiting is good news, no history or no requests yet is a first use (BRD-01).
  const filtered =
    view === 'all'
      ? Boolean(
          search.type || search.status || search.requester || search.overdue || search.unassigned,
        )
      : Boolean(search.type || search.q)
  const empty = filtered
    ? {
        illustration: 'search' as const,
        title: t('inbox.emptyFiltered'),
        description: t('inbox.emptyFilteredDescription'),
      }
    : {
        pending: {
          illustration: 'happy' as const,
          title: t('inbox.emptyPendingTitle'),
          description: t('inbox.emptyPending'),
        },
        decided: {
          illustration: 'empty' as const,
          title: t('inbox.emptyDecided'),
          description: t('inbox.emptyDecidedDescription'),
        },
        all: {
          illustration: 'empty' as const,
          title: t('inbox.emptyAll'),
          description: t('inbox.emptyAllDescription'),
        },
      }[view]

  const content = (
    <QueryStates
      query={list}
      loading={
        <div className="grid gap-3" aria-busy="true">
          <Skeleton className="h-36 w-full rounded-xl" />
          <Skeleton className="h-36 w-full rounded-xl" />
        </div>
      }
    >
      {items.length === 0 ? (
        <EmptyState {...empty} />
      ) : isDesktop ? (
        <div className="overflow-hidden rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                {selectable && (
                  <TableHead className="w-12 px-4">
                    <input
                      type="checkbox"
                      className="size-4 accent-primary"
                      aria-label={t('inbox.selectAll')}
                      checked={
                        selected.size > 0 && selected.size === Math.min(items.length, BULK_MAX)
                      }
                      onChange={(event) =>
                        setSelected(
                          event.target.checked
                            ? new Set(items.slice(0, BULK_MAX).map((item) => item.id))
                            : new Set(),
                        )
                      }
                    />
                  </TableHead>
                )}
                <TableHead className={cn(!selectable && 'px-4')}>
                  {t('inbox.columns.requester')}
                </TableHead>
                <TableHead>{t('inbox.columns.request')}</TableHead>
                {!open && <TableHead>{t('inbox.columns.period')}</TableHead>}
                <TableHead className="px-4">
                  {view === 'pending'
                    ? t('inbox.columns.waiting')
                    : view === 'decided'
                      ? t('inbox.columns.myDecision')
                      : t('inbox.columns.status')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => (
                <TableRow
                  key={item.id}
                  data-state={search.instance === item.id ? 'selected' : undefined}
                  className={cn(
                    search.instance === item.id && 'shadow-[inset_3px_0_0_var(--primary)]',
                  )}
                >
                  {selectable && (
                    <TableCell className="px-4 align-top">
                      <input
                        type="checkbox"
                        className="size-4 accent-primary"
                        aria-label={t('inbox.select', { name: item.requester.fullName })}
                        checked={selected.has(item.id)}
                        onChange={(event) => toggle(item.id, event.target.checked)}
                      />
                    </TableCell>
                  )}
                  <TableCell className={cn('align-top', !selectable && 'px-4')}>
                    <p className="font-medium">{item.requester.fullName}</p>
                    {item.requester.positionTitle && (
                      <p className="text-sm text-muted-foreground">
                        {item.requester.positionTitle}
                      </p>
                    )}
                  </TableCell>
                  <TableCell className="align-top whitespace-normal">
                    <button
                      type="button"
                      className="text-left font-medium underline-offset-4 hover:underline"
                      onClick={() => onSearchChange({ ...search, instance: item.id })}
                    >
                      {item.card.title}
                    </button>
                    <p className="text-sm text-muted-foreground">
                      {requestTypeLabel(t, item.requestType)}
                      {item.status === 'pending' && item.totalSteps > 1 && (
                        <>
                          {' '}
                          · {t('inbox.stepOf', { step: item.step ?? 1, total: item.totalSteps })}
                        </>
                      )}
                    </p>
                  </TableCell>
                  {!open && (
                    <TableCell className="align-top text-muted-foreground">
                      {item.card.period
                        ? formatDayRange(item.card.period.from, item.card.period.to, language)
                        : '—'}
                    </TableCell>
                  )}
                  <TableCell className="px-4 align-top whitespace-normal">
                    {view === 'pending' && (
                      <span className="text-muted-foreground">
                        {waitingTime(t, item.stepStartedAt) ?? '—'}
                      </span>
                    )}
                    {view === 'decided' && item.myAction && (
                      <div className="grid justify-items-start gap-1">
                        <StatusBadge
                          status={item.myAction.action === 'approve' ? 'success' : 'danger'}
                        >
                          {item.myAction.action === 'approve'
                            ? t('inbox.myApproved')
                            : t('inbox.myRejected')}
                        </StatusBadge>
                        <span className="text-sm text-muted-foreground">
                          {format.dateTime(item.myAction.actedAt)}
                        </span>
                      </div>
                    )}
                    {view === 'all' && (
                      <div className="grid justify-items-start gap-1">
                        <ApprovalStatusBadge status={item.status} />
                        {waitingForLine(t, item) && (
                          <span className="text-sm text-muted-foreground">
                            {waitingForLine(t, item)}
                          </span>
                        )}
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <ul aria-label={t('inbox.listLabel')} className="grid gap-3">
          {items.map((item) => (
            <li key={item.id}>
              <ApprovalCard
                item={item}
                variant={
                  view === 'pending' ? 'pending' : view === 'decided' ? 'decided' : 'overview'
                }
                open={openItem(item)}
                selected={open === item.id}
                onDecide={view === 'pending' ? (mode) => decide(item, mode) : undefined}
                decisionsDisabled={!online}
              />
            </li>
          ))}
        </ul>
      )}
      <LoadMore
        className="mt-4"
        hasNextPage={list.hasNextPage}
        isFetchingNextPage={list.isFetchingNextPage}
        fetchNextPage={list.fetchNextPage}
      />
    </QueryStates>
  )

  return (
    <div className="grid min-w-0 gap-4">
      <TypeChips
        value={search.type}
        counts={counts}
        onChange={(type) => onSearchChange({ ...search, type, instance: undefined })}
      />
      {view === 'all' ? (
        <OverviewFilters search={search} onSearchChange={onSearchChange} />
      ) : (
        <div className="grid max-w-md gap-2">
          <Label htmlFor={searchId}>{t('inbox.search')}</Label>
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
              placeholder={t('inbox.searchPlaceholder')}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="pl-9 lg:pl-8"
            />
          </div>
        </div>
      )}
      {isTablet ? (
        <div
          className={cn(
            'grid items-start gap-4',
            open && 'md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_24rem]',
          )}
        >
          <div
            className="min-w-0"
            onPointerEnter={() => void loadDetail()}
            onFocusCapture={() => void loadDetail()}
          >
            {content}
          </div>
          {open && (
            <aside
              aria-label={t('inbox.detailPanel')}
              className="min-w-0 rounded-xl border bg-card p-4 md:sticky md:top-(--sticky-top)"
            >
              <Suspense fallback={<DetailPanelSkeleton />}>
                <ApprovalDetailView
                  key={open}
                  instanceId={open}
                  variant="panel"
                  onClose={() => onSearchChange({ ...search, instance: undefined })}
                />
              </Suspense>
            </aside>
          )}
        </div>
      ) : (
        content
      )}
      {selectable && selected.size > 0 && (
        <SelectionBar count={selected.size} onClear={() => setSelected(new Set())}>
          <Button
            type="button"
            disabled={!online}
            onClick={() => {
              setBulkMounted(true)
              setBulkOpen(true)
            }}
          >
            <CheckIcon aria-hidden="true" />
            {t('bulk.action', { count: selected.size })}
          </Button>
        </SelectionBar>
      )}
      {bulkMounted && (
        <Suspense fallback={null}>
          <BulkApproveDialog
            open={bulkOpen}
            onOpenChange={setBulkOpen}
            items={items.filter((item) => selected.has(item.id))}
            onDone={() => setSelected(new Set())}
          />
        </Suspense>
      )}
      {/* Below the list, as on Home (OPS-07): it appears once the push config lands, and above the
          list it pushed everything down (OPS-08). */}
      {view === 'pending' && <PushPromptCard />}
      {decision.sheet}
      {view === 'pending' && !online && (
        <p className="text-sm font-medium text-warning">{t('decision.offline')}</p>
      )}
      {company && view !== 'all' && (
        <p className="sr-only">
          <Link to="/$company/approvals" params={{ company: code }}>
            {t('inbox.title')}
          </Link>
        </p>
      )}
    </div>
  )
}

/** "Semua" filters (APR-02): status, requester, waiting over 3 days and needing assignment. */
function OverviewFilters({
  search,
  onSearchChange,
}: {
  search: InboxSearch
  onSearchChange: (search: InboxSearch) => void
}) {
  const { t } = useTranslation('approvals')
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(search)
  const [requester, setRequester] = useState<PickedEmployee | null>(null)
  const overdueId = useId()
  const unassignedId = useId()
  useEffect(() => {
    if (open) setDraft(search)
  }, [open, search])
  const active = [search.status, search.requester, search.overdue, search.unassigned].filter(
    Boolean,
  ).length

  const controls = (value: InboxSearch, change: (next: InboxSearch) => void) => (
    <>
      <div className="grid gap-2">
        <Label htmlFor={`${overdueId}-status`}>{t('inbox.filters.status')}</Label>
        <NativeSelect
          id={`${overdueId}-status`}
          value={value.status ?? ''}
          onChange={(event) =>
            change({
              ...value,
              status: (event.target.value || undefined) as ApprovalStatus | undefined,
            })
          }
        >
          <option value="">{t('inbox.filters.anyStatus')}</option>
          {STATUSES.map((status) => (
            <option key={status} value={status}>
              {t(`status.${status}`)}
            </option>
          ))}
        </NativeSelect>
      </div>
      <EmployeePickerField
        label={t('inbox.filters.requester')}
        value={requester}
        onChange={(picked) => {
          setRequester(picked)
          change({ ...value, requester: picked?.id })
        }}
      />
      <div className="flex min-h-11 items-center justify-between gap-3 lg:min-h-9">
        <Label htmlFor={overdueId}>{t('inbox.filters.overdue')}</Label>
        <Switch
          id={overdueId}
          checked={Boolean(value.overdue)}
          onCheckedChange={(checked) => change({ ...value, overdue: checked || undefined })}
        />
      </div>
      <div className="flex min-h-11 items-center justify-between gap-3 lg:min-h-9">
        <Label htmlFor={unassignedId}>{t('inbox.filters.unassigned')}</Label>
        <Switch
          id={unassignedId}
          checked={Boolean(value.unassigned)}
          onCheckedChange={(checked) => change({ ...value, unassigned: checked || undefined })}
        />
      </div>
    </>
  )

  if (isDesktop) {
    return (
      <div className="grid grid-cols-[minmax(0,12rem)_minmax(0,1fr)_auto_auto] items-end gap-4 rounded-xl border bg-card p-4">
        {controls(search, (next) => onSearchChange({ ...next, instance: undefined }))}
      </div>
    )
  }
  return (
    <div>
      <FilterSheet
        open={open}
        onOpenChange={setOpen}
        activeCount={active}
        onApply={() => {
          onSearchChange({ ...draft, instance: undefined })
          setOpen(false)
        }}
        onReset={() => {
          setRequester(null)
          onSearchChange({ type: search.type })
          setOpen(false)
        }}
      >
        {controls(draft, setDraft)}
      </FilterSheet>
    </div>
  )
}

/** The detail panel while its code loads: the shape of its header and first lines. */
function DetailPanelSkeleton() {
  return (
    <div className="grid gap-3" aria-busy="true">
      <Skeleton className="h-6 w-2/3" />
      <Skeleton className="h-4 w-1/2" />
      <Skeleton className="h-24 w-full" />
    </div>
  )
}
