import { MessageSquarePlusIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  getListMyFeedbackQueryKey,
  listMyFeedback,
} from '@/api/generated/endpoints/feedback/feedback'
import type { FeedbackStatus, MyFeedbackItem } from '@/api/generated/model'
import { useCursorList } from '@/api/use-cursor-list'
import { EmptyState } from '@/components/empty-state'
import { LoadMore } from '@/components/load-more'
import { PageHeader } from '@/components/page-header'
import { QueryStates } from '@/components/query-states'
import { type Status, StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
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
import { useMediaQuery } from '@/lib/use-media-query'
import { pageHelp } from '../content/page-help'
import { useFeedback } from './use-feedback'

export const feedbackStatusTone: Record<FeedbackStatus, Status> = {
  new: 'info',
  in_review: 'warning',
  done: 'success',
}

/**
 * "Masukan saya" (`/help/feedback`, OPS-06): the person's own feedback, newest first, with its
 * category, first line, status and date. Read-only; the admin's note is never shown.
 */
export function MyFeedbackPage() {
  const { t } = useTranslation('help')
  const feedback = useFeedback()
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const list = useCursorList<MyFeedbackItem>({
    queryKey: getListMyFeedbackQueryKey(),
    fetchPage: (cursor, signal) => listMyFeedback({ cursor }, { signal }),
  })
  const items = list.items ?? []
  const send = feedback.available ? (
    <Button type="button" onClick={() => feedback.open()}>
      <MessageSquarePlusIcon aria-hidden="true" />
      {t('home.feedback.title')}
    </Button>
  ) : undefined

  return (
    <div className="mx-auto grid w-full max-w-4xl">
      <PageHeader
        title={t('myFeedback.title')}
        description={t('myFeedback.description')}
        help={pageHelp.feedback}
        actions={items.length > 0 ? send : undefined}
      />
      <QueryStates
        query={list}
        loading={
          <div className="grid gap-3" aria-busy="true">
            <Skeleton className="h-20 rounded-xl" />
            <Skeleton className="h-20 rounded-xl" />
          </div>
        }
      >
        {items.length === 0 ? (
          <EmptyState
            illustration="empty"
            title={t('myFeedback.emptyTitle')}
            description={t('myFeedback.empty')}
            action={send}
          />
        ) : isDesktop ? (
          <FeedbackTable items={items} />
        ) : (
          <FeedbackCards items={items} />
        )}
        <LoadMore
          hasNextPage={list.hasNextPage}
          isFetchingNextPage={list.isFetchingNextPage}
          fetchNextPage={() => list.fetchNextPage()}
          className="mt-4"
        />
      </QueryStates>
    </div>
  )
}

function CategoryBadge({ item }: { item: MyFeedbackItem }) {
  const { t } = useTranslation('help')
  return <StatusBadge status="neutral">{t(`feedback.category.${item.category}`)}</StatusBadge>
}

function StatusOf({ item }: { item: MyFeedbackItem }) {
  const { t } = useTranslation('help')
  return (
    <StatusBadge status={feedbackStatusTone[item.status]}>
      {t(`myFeedback.status.${item.status}`)}
    </StatusBadge>
  )
}

function FeedbackCards({ items }: { items: readonly MyFeedbackItem[] }) {
  const format = useFormat()
  return (
    <ul className="grid gap-3">
      {items.map((item) => (
        <li key={item.id} className="grid gap-2 rounded-xl border bg-card p-4">
          <div className="flex flex-wrap items-center gap-2">
            <CategoryBadge item={item} />
            <StatusOf item={item} />
          </div>
          <p className="text-sm text-pretty break-words">{item.excerpt}</p>
          <p className="text-xs text-muted-foreground">{format.date(item.createdAt)}</p>
        </li>
      ))}
    </ul>
  )
}

function FeedbackTable({ items }: { items: readonly MyFeedbackItem[] }) {
  const { t } = useTranslation('help')
  const format = useFormat()
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t('myFeedback.columns.date')}</TableHead>
          <TableHead>{t('myFeedback.columns.category')}</TableHead>
          <TableHead>{t('myFeedback.columns.message')}</TableHead>
          <TableHead>{t('myFeedback.columns.status')}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item) => (
          <TableRow key={item.id}>
            <TableCell className="whitespace-nowrap">{format.date(item.createdAt)}</TableCell>
            <TableCell>
              <CategoryBadge item={item} />
            </TableCell>
            <TableCell className="max-w-md whitespace-normal break-words">{item.excerpt}</TableCell>
            <TableCell>
              <StatusOf item={item} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
