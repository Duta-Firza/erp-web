import { useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { LucideIcon } from 'lucide-react'
import {
  CalendarIcon,
  ClipboardListIcon,
  ClipboardPenIcon,
  ClockIcon,
  PlusIcon,
  TreePalmIcon,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  getListMyApprovalRequestsQueryKey,
  listMyApprovalRequests,
  useWithdrawApproval,
} from '@/api/generated/endpoints/approvals/approvals'
import type { ApprovalListItem, ApprovalRequestType, ApprovalStatus } from '@/api/generated/model'
import { useCursorList } from '@/api/use-cursor-list'
import { useActiveCompany } from '@/app/navigation'
import { ConfirmSheet } from '@/components/confirm-sheet'
import { EmptyState } from '@/components/empty-state'
import { FilterSheet } from '@/components/filter-sheet'
import { LoadMore } from '@/components/load-more'
import { PageHeader } from '@/components/page-header'
import { QueryStates } from '@/components/query-states'
import { StickyActionBar } from '@/components/sticky-action-bar'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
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
import { useMediaQuery } from '@/lib/use-media-query'
import { useOnlineStatus } from '@/lib/use-online-status'
import { pageHelp } from '@/modules/help/content/page-help'
import { ApprovalStatusBadge } from '../detail/approval-timeline'
import { decisionErrorMessage } from '../detail/decision-error'
import { waitingForLine } from '../inbox/approval-card'
import { requestTypeLabel } from '../labels'
import { invalidateApprovals } from '../use-approvals-summary'
import { NewRequestSheet } from './new-request-sheet'

export interface MyRequestsSearch {
  type?: ApprovalRequestType
  status?: ApprovalStatus
}

const TYPES: readonly ApprovalRequestType[] = [
  'leave_request',
  'leave_cancellation',
  'attendance_correction',
]
const STATUSES: readonly ApprovalStatus[] = ['pending', 'approved', 'rejected', 'cancelled']

/** Request types whose module has its own detail page in the web app: the rows open it. */
const MODULE_PAGES: readonly ApprovalRequestType[] = [
  'leave_request',
  'leave_cancellation',
  'attendance_correction',
]

/** Where a row opens: the module's page (`card.link`), else the approval detail. */
function requestHref(code: string, item: ApprovalListItem): string {
  return MODULE_PAGES.includes(item.requestType)
    ? `/${code}/${item.card.link}`
    : `/${code}/approvals/${item.id}`
}

const typeIcons: Partial<Record<ApprovalRequestType, LucideIcon>> = {
  leave_request: TreePalmIcon,
  leave_cancellation: TreePalmIcon,
  attendance_correction: ClipboardPenIcon,
}

/** The module's own status, when it differs from the outcome (an approved leave cancelled later). */
function moduleStatus(
  t: ReturnType<typeof useTranslation<'approvals'>>['t'],
  item: ApprovalListItem,
): string | undefined {
  const code = item.card.requestStatus
  if (code === 'cancellation_pending' || code === 'cancelled')
    return t(`requests.requestStatus.${code}`)
  return undefined
}

interface MyRequestsPageProps {
  search: MyRequestsSearch
  onSearchChange: (search: MyRequestsSearch) => void
}

/**
 * "Pengajuan" (`/$company/requests`, APR-02): my own requests in this company across every type,
 * newest first, filterable by type and status, with "Menunggu persetujuan …" while pending and
 * "Batalkan pengajuan". "Ajukan" opens the request types' forms. Cards on phones (two columns on
 * tablets), a table on desktop.
 */
export function MyRequestsPage({ search, onSearchChange }: MyRequestsPageProps) {
  const { t, i18n } = useTranslation('approvals')
  const { t: tc } = useTranslation()
  const { t: tl } = useTranslation('leave')
  const language = i18n.resolvedLanguage ?? 'id'
  const company = useActiveCompany()
  const format = useFormat()
  const online = useOnlineStatus()
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const queryClient = useQueryClient()
  const [creating, setCreating] = useState(false)
  const [withdrawing, setWithdrawing] = useState<ApprovalListItem>()
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [draft, setDraft] = useState(search)
  const code = company?.code.toLowerCase() ?? ''
  const params = { requestType: search.type, status: search.status, limit: 20 }
  const list = useCursorList({
    queryKey: getListMyApprovalRequestsQueryKey(params),
    fetchPage: (cursor, signal) => listMyApprovalRequests({ ...params, cursor }, { signal }),
  })
  const withdraw = useWithdrawApproval({
    mutation: {
      onSuccess: async () => {
        toast.success(t('detail.withdrawn'))
        await invalidateApprovals(queryClient)
      },
      onError: (error) => toast.error(decisionErrorMessage(t, tc, error, language)),
    },
  })
  useEffect(() => {
    if (filtersOpen) setDraft(search)
  }, [filtersOpen, search])
  const items = list.items ?? []
  const filtered = Boolean(search.type || search.status)

  const filterControls = (value: MyRequestsSearch, change: (next: MyRequestsSearch) => void) => (
    <>
      <div className="grid gap-2">
        <Label htmlFor="requests-type">{t('requests.typeFilter')}</Label>
        <NativeSelect
          id="requests-type"
          value={value.type ?? ''}
          onChange={(event) =>
            change({
              ...value,
              type: (event.target.value || undefined) as ApprovalRequestType | undefined,
            })
          }
        >
          <option value="">{t('requests.anyType')}</option>
          {TYPES.map((type) => (
            <option key={type} value={type}>
              {requestTypeLabel(t, type)}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="requests-status">{t('requests.statusFilter')}</Label>
        <NativeSelect
          id="requests-status"
          value={value.status ?? ''}
          onChange={(event) =>
            change({
              ...value,
              status: (event.target.value || undefined) as ApprovalStatus | undefined,
            })
          }
        >
          <option value="">{t('requests.anyStatus')}</option>
          {STATUSES.map((status) => (
            <option key={status} value={status}>
              {t(`status.${status}`)}
            </option>
          ))}
        </NativeSelect>
      </div>
    </>
  )

  const newButton = (
    <Button type="button" onClick={() => setCreating(true)}>
      <PlusIcon aria-hidden="true" />
      {t('requests.new')}
    </Button>
  )

  return (
    <>
      <PageHeader
        help={pageHelp.requests}
        title={t('requests.title')}
        description={t('requests.description')}
        actions={isDesktop && newButton}
      />
      {/* LEV-06: on phones "Cuti" has no tab; its balances and history are one tap away. */}
      <Link
        to="/$company/leave"
        params={{ company: company?.code.toLowerCase() ?? '' }}
        className="-mt-2 mb-4 flex min-h-11 items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline lg:min-h-0"
      >
        <TreePalmIcon className="size-4 shrink-0" aria-hidden="true" />
        {tl('area.balancesLink')}
      </Link>
      <div className="grid min-w-0 gap-4">
        {isDesktop ? (
          <div className="grid max-w-xl grid-cols-2 gap-4">
            {filterControls(search, onSearchChange)}
          </div>
        ) : (
          <div>
            <FilterSheet
              open={filtersOpen}
              onOpenChange={setFiltersOpen}
              activeCount={[search.type, search.status].filter(Boolean).length}
              onApply={() => {
                onSearchChange(draft)
                setFiltersOpen(false)
              }}
              onReset={() => {
                onSearchChange({})
                setFiltersOpen(false)
              }}
            >
              {filterControls(draft, setDraft)}
            </FilterSheet>
          </div>
        )}
        <QueryStates
          query={list}
          loading={
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-1" aria-busy="true">
              <Skeleton className="h-28 w-full rounded-xl" />
              <Skeleton className="h-28 w-full rounded-xl" />
            </div>
          }
        >
          {items.length === 0 ? (
            <EmptyState
              illustration={filtered ? 'search' : 'empty'}
              title={filtered ? t('requests.emptyFiltered') : t('requests.empty')}
              description={
                filtered ? t('requests.emptyFilteredDescription') : t('requests.emptyDescription')
              }
              action={!filtered && isDesktop ? newButton : undefined}
            />
          ) : isDesktop ? (
            <div className="overflow-hidden rounded-xl border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="px-4">{t('requests.columns.request')}</TableHead>
                    <TableHead>{t('requests.columns.period')}</TableHead>
                    <TableHead>{t('requests.columns.status')}</TableHead>
                    <TableHead>{t('requests.columns.submitted')}</TableHead>
                    <TableHead className="px-4">
                      <span className="sr-only">{tc('actions.moreActions')}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="px-4 align-top whitespace-normal">
                        <a
                          href={requestHref(code, item)}
                          className="font-medium underline-offset-4 hover:underline"
                        >
                          {item.card.title}
                        </a>
                        <p className="text-sm text-muted-foreground">
                          {[requestTypeLabel(t, item.requestType), item.card.subtitle]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </TableCell>
                      <TableCell className="align-top text-muted-foreground">
                        {item.card.period
                          ? formatDayRange(item.card.period.from, item.card.period.to, language)
                          : '—'}
                      </TableCell>
                      <TableCell className="align-top whitespace-normal">
                        <div className="grid justify-items-start gap-1">
                          <ApprovalStatusBadge status={item.status} />
                          {moduleStatus(t, item) && (
                            <span className="text-sm text-muted-foreground">
                              {moduleStatus(t, item)}
                            </span>
                          )}
                          {waitingForLine(t, item) && (
                            <span className="text-sm text-muted-foreground">
                              {waitingForLine(t, item)}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="align-top text-muted-foreground">
                        {format.date(item.submittedAt)}
                      </TableCell>
                      <TableCell className="px-4 text-right align-top">
                        {item.status === 'pending' && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={!online}
                            onClick={() => setWithdrawing(item)}
                          >
                            {t('requests.withdraw')}
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <ul aria-label={t('requests.listLabel')} className="grid gap-3 md:grid-cols-2">
              {items.map((item) => {
                const Icon = typeIcons[item.requestType] ?? ClipboardListIcon
                const waiting = waitingForLine(t, item)
                return (
                  <li key={item.id}>
                    <article className="grid h-full gap-3 rounded-xl border bg-card p-4">
                      <div className="flex items-start gap-3">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                          <Icon className="size-5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm text-muted-foreground">
                            {requestTypeLabel(t, item.requestType)}
                          </p>
                          <a
                            href={requestHref(code, item)}
                            className="block font-semibold text-pretty underline-offset-4 hover:underline"
                          >
                            {item.card.title}
                          </a>
                          {item.card.subtitle && (
                            <p className="text-sm text-muted-foreground">{item.card.subtitle}</p>
                          )}
                        </div>
                        <ApprovalStatusBadge status={item.status} />
                      </div>
                      <div className="grid gap-1 text-sm text-muted-foreground">
                        {item.card.period && (
                          <p className="flex items-center gap-1.5">
                            <CalendarIcon className="size-4" aria-hidden="true" />
                            {formatDayRange(item.card.period.from, item.card.period.to, language)}
                          </p>
                        )}
                        {waiting && (
                          <p className="flex items-start gap-1.5">
                            <ClockIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                            {waiting}
                          </p>
                        )}
                        {moduleStatus(t, item) && <p>{moduleStatus(t, item)}</p>}
                      </div>
                      {item.status === 'pending' && (
                        <Button
                          type="button"
                          variant="outline"
                          className="justify-self-start"
                          disabled={!online}
                          onClick={() => setWithdrawing(item)}
                        >
                          {t('requests.withdraw')}
                        </Button>
                      )}
                    </article>
                  </li>
                )
              })}
            </ul>
          )}
          <LoadMore
            className="mt-4"
            hasNextPage={list.hasNextPage}
            isFetchingNextPage={list.isFetchingNextPage}
            fetchNextPage={list.fetchNextPage}
          />
        </QueryStates>
      </div>
      {!isDesktop && <StickyActionBar>{newButton}</StickyActionBar>}
      <NewRequestSheet open={creating} onOpenChange={setCreating} />
      <ConfirmSheet
        open={withdrawing !== undefined}
        onOpenChange={(next) => {
          if (!next) setWithdrawing(undefined)
        }}
        title={t('detail.withdrawTitle')}
        description={
          withdrawing
            ? t('detail.withdrawDescription', { title: withdrawing.card.title })
            : undefined
        }
        confirmLabel={t('requests.withdraw')}
        destructive
        onConfirm={() => {
          if (withdrawing) withdraw.mutate({ id: withdrawing.id })
          setWithdrawing(undefined)
        }}
      />
    </>
  )
}
