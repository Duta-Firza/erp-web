import { Link } from '@tanstack/react-router'
import { ImageIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  getListFeedbackQueryKey,
  listFeedback,
  useGetFeedbackSummary,
} from '@/api/generated/endpoints/group/group'
import type { FeedbackCategory, FeedbackListItem, ListFeedbackParams } from '@/api/generated/model'
import { useCursorList } from '@/api/use-cursor-list'
import { EmptyState } from '@/components/empty-state'
import { FilterSheet } from '@/components/filter-sheet'
import { LoadMore } from '@/components/load-more'
import { PageHeader } from '@/components/page-header'
import { QueryStates } from '@/components/query-states'
import { StatusBadge } from '@/components/status-badge'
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
import { isDay } from '@/lib/day'
import { useFormat } from '@/lib/format'
import { mediaQueries } from '@/lib/media'
import { useMediaQuery } from '@/lib/use-media-query'
import { pageHelp } from '@/modules/help/content/page-help'
import { feedbackStatusTone } from '@/modules/help/feedback/my-feedback-page'
import { useMe } from '@/modules/iam/session'
import type { FeedbackInboxSearch } from './feedback-search'

/** Feedback counts refresh on focus and every 60 seconds while visible, like the other counts. */
export const FEEDBACK_SUMMARY_REFRESH_MS = 60_000

const categories: readonly FeedbackCategory[] = ['bug', 'suggestion', 'question']

/** Local midnight of a `YYYY-MM-DD` day as an ISO instant, plus `days`. */
function startOfDay(day: string, days = 0): string {
  const date = new Date(`${day}T00:00:00`)
  date.setDate(date.getDate() + days)
  return date.toISOString()
}

function paramsOf(search: FeedbackInboxSearch): ListFeedbackParams {
  return {
    status:
      search.status === 'all'
        ? 'new,in_review,done'
        : search.status === undefined
          ? 'new,in_review'
          : search.status,
    ...(search.category && { category: search.category }),
    ...(search.companyId && { companyId: search.companyId }),
    ...(search.from && isDay(search.from) && { from: startOfDay(search.from) }),
    ...(search.to && isDay(search.to) && { to: startOfDay(search.to, 1) }),
  }
}

interface FeedbackInboxPageProps {
  search: FeedbackInboxSearch
  onSearchChange: (search: FeedbackInboxSearch) => void
}

/**
 * "Masukan" (`/group/feedback`, OPS-06): every feedback item, newest first, with the counts
 * "Baru" and "Ditinjau". Filters: status (default "Terbuka": new and in review), category, company
 * and a date range. Cards on phones, a table from 1024 px; an item opens its detail page.
 */
export function FeedbackInboxPage({ search, onSearchChange }: FeedbackInboxPageProps) {
  const { t } = useTranslation('help')
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const summary = useGetFeedbackSummary({
    query: { refetchInterval: FEEDBACK_SUMMARY_REFRESH_MS, refetchIntervalInBackground: false },
  })
  const params = paramsOf(search)
  const list = useCursorList<FeedbackListItem>({
    queryKey: getListFeedbackQueryKey(params),
    fetchPage: (cursor, signal) => listFeedback({ ...params, cursor }, { signal }),
  })
  const items = list.items ?? []
  const [filterOpen, setFilterOpen] = useState(false)
  const [draft, setDraft] = useState(search)
  const activeCount = [
    search.status,
    search.category,
    search.companyId,
    search.from || search.to,
  ].filter(Boolean).length

  return (
    <>
      <PageHeader
        title={t('inbox.title')}
        description={t('inbox.description')}
        help={pageHelp.groupOperations}
      />
      {summary.data && (
        <p className="mb-4 flex flex-wrap gap-2" role="status">
          <StatusBadge status="info">
            {t('inbox.counts.new', { count: summary.data.new })}
          </StatusBadge>
          <StatusBadge status="warning">
            {t('inbox.counts.inReview', { count: summary.data.inReview })}
          </StatusBadge>
        </p>
      )}
      {isDesktop ? (
        <div className="mb-4">
          <FilterFields search={search} onChange={onSearchChange} inline />
        </div>
      ) : (
        <div className="mb-4">
          <FilterSheet
            open={filterOpen}
            onOpenChange={(open) => {
              if (open) setDraft(search)
              setFilterOpen(open)
            }}
            activeCount={activeCount}
            onApply={() => {
              onSearchChange(draft)
              setFilterOpen(false)
            }}
            onReset={() => setDraft({})}
          >
            <FilterFields search={draft} onChange={setDraft} />
          </FilterSheet>
        </div>
      )}
      <QueryStates
        query={list}
        loading={
          <div className="grid gap-3" aria-busy="true">
            <Skeleton className="h-24 rounded-xl" />
            <Skeleton className="h-24 rounded-xl" />
          </div>
        }
      >
        {items.length === 0 ? (
          <EmptyState
            illustration="empty"
            title={t('inbox.emptyTitle')}
            description={t('inbox.empty')}
          />
        ) : isDesktop ? (
          <InboxTable items={items} />
        ) : (
          <InboxCards items={items} />
        )}
        <LoadMore
          hasNextPage={list.hasNextPage}
          isFetchingNextPage={list.isFetchingNextPage}
          fetchNextPage={() => list.fetchNextPage()}
          className="mt-4"
        />
      </QueryStates>
    </>
  )
}

function FilterFields({
  search,
  onChange,
  inline = false,
}: {
  search: FeedbackInboxSearch
  onChange: (search: FeedbackInboxSearch) => void
  inline?: boolean
}) {
  const { t } = useTranslation('help')
  const me = useMe()
  const ids = { status: useId(), category: useId(), company: useId(), from: useId(), to: useId() }
  const statuses = ['open', 'new', 'in_review', 'done', 'all'] as const
  return (
    <div className={inline ? 'grid grid-cols-5 gap-3' : 'grid gap-4'}>
      <div className="grid gap-2">
        <Label htmlFor={ids.status}>{t('inbox.filters.status')}</Label>
        <NativeSelect
          id={ids.status}
          value={search.status ?? 'open'}
          onChange={(event) => {
            const value = event.target.value
            onChange({
              ...search,
              status:
                value === 'new' || value === 'in_review' || value === 'done' || value === 'all'
                  ? value
                  : undefined,
            })
          }}
        >
          {statuses.map((status) => (
            <NativeSelectOption key={status} value={status}>
              {t(`inbox.filters.statuses.${status}`)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      <div className="grid gap-2">
        <Label htmlFor={ids.category}>{t('inbox.filters.category')}</Label>
        <NativeSelect
          id={ids.category}
          value={search.category ?? ''}
          onChange={(event) => {
            const value = categories.find((category) => category === event.target.value)
            onChange({ ...search, category: value })
          }}
        >
          <NativeSelectOption value="">{t('inbox.filters.allCategories')}</NativeSelectOption>
          {categories.map((category) => (
            <NativeSelectOption key={category} value={category}>
              {t(`feedback.category.${category}`)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      <div className="grid gap-2">
        <Label htmlFor={ids.company}>{t('inbox.filters.company')}</Label>
        <NativeSelect
          id={ids.company}
          value={search.companyId ?? ''}
          onChange={(event) => onChange({ ...search, companyId: event.target.value || undefined })}
        >
          <NativeSelectOption value="">{t('inbox.filters.allCompanies')}</NativeSelectOption>
          {(me?.companies ?? []).map((company) => (
            <NativeSelectOption key={company.id} value={company.id}>
              {company.code} · {company.displayName}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      <div className="grid gap-2">
        <Label htmlFor={ids.from}>{t('inbox.filters.from')}</Label>
        <Input
          id={ids.from}
          type="date"
          value={search.from ?? ''}
          onChange={(event) => onChange({ ...search, from: event.target.value || undefined })}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={ids.to}>{t('inbox.filters.to')}</Label>
        <Input
          id={ids.to}
          type="date"
          value={search.to ?? ''}
          onChange={(event) => onChange({ ...search, to: event.target.value || undefined })}
        />
      </div>
    </div>
  )
}

function Badges({ item }: { item: FeedbackListItem }) {
  const { t } = useTranslation('help')
  return (
    <>
      <StatusBadge status="neutral">{t(`feedback.category.${item.category}`)}</StatusBadge>
      <StatusBadge status={feedbackStatusTone[item.status]}>
        {t(`myFeedback.status.${item.status}`)}
      </StatusBadge>
    </>
  )
}

function ScreenshotMark({ item }: { item: FeedbackListItem }) {
  const { t } = useTranslation('help')
  if (!item.hasAttachment) return null
  return (
    <ImageIcon
      className="size-4 shrink-0 text-muted-foreground"
      aria-label={t('inbox.hasScreenshot')}
      role="img"
    />
  )
}

function InboxCards({ items }: { items: readonly FeedbackListItem[] }) {
  const { t } = useTranslation('help')
  const format = useFormat()
  return (
    <ul className="grid gap-3">
      {items.map((item) => (
        <li key={item.id}>
          <Link
            to="/group/feedback/$feedbackId"
            params={{ feedbackId: item.id }}
            className="grid gap-2 rounded-xl border bg-card p-4 transition-colors hover:bg-accent"
          >
            <span className="flex flex-wrap items-center gap-2">
              <Badges item={item} />
              <ScreenshotMark item={item} />
            </span>
            <span className="text-sm text-pretty break-words">{item.excerpt}</span>
            <span className="text-xs text-muted-foreground">
              {item.reporter.fullName} · {item.company?.code ?? t('inbox.noCompany')} ·{' '}
              {format.dateTime(item.createdAt)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

function InboxTable({ items }: { items: readonly FeedbackListItem[] }) {
  const { t } = useTranslation('help')
  const format = useFormat()
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t('inbox.columns.time')}</TableHead>
          <TableHead>{t('inbox.columns.category')}</TableHead>
          <TableHead>{t('inbox.columns.message')}</TableHead>
          <TableHead>{t('inbox.columns.reporter')}</TableHead>
          <TableHead>{t('inbox.columns.company')}</TableHead>
          <TableHead>{t('inbox.columns.status')}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item) => (
          <TableRow key={item.id}>
            <TableCell className="whitespace-nowrap">{format.dateTime(item.createdAt)}</TableCell>
            <TableCell>
              <StatusBadge status="neutral">{t(`feedback.category.${item.category}`)}</StatusBadge>
            </TableCell>
            <TableCell className="max-w-sm whitespace-normal">
              <Link
                to="/group/feedback/$feedbackId"
                params={{ feedbackId: item.id }}
                className="flex items-start gap-2 font-medium break-words underline-offset-4 hover:underline"
              >
                <span className="min-w-0">{item.excerpt}</span>
                <ScreenshotMark item={item} />
              </Link>
            </TableCell>
            <TableCell>{item.reporter.fullName}</TableCell>
            <TableCell>{item.company?.code ?? t('inbox.noCompany')}</TableCell>
            <TableCell>
              <StatusBadge status={feedbackStatusTone[item.status]}>
                {t(`myFeedback.status.${item.status}`)}
              </StatusBadge>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
