import { useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { BellOffIcon, CheckCheckIcon, SettingsIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  getGetUnreadNotificationCountQueryKey,
  getListNotificationsQueryKey,
  listNotifications,
  useListNotifications,
  useMarkAllNotificationsRead,
} from '@/api/generated/endpoints/notifications/notifications'
import {
  ListNotificationsUnread,
  type Notification as NotificationItem,
} from '@/api/generated/model'
import { problemMessage } from '@/api/problem-message'
import { useCursorList } from '@/api/use-cursor-list'
import { EmptyState } from '@/components/empty-state'
import { List } from '@/components/list'
import { LoadMore } from '@/components/load-more'
import { PageHeader } from '@/components/page-header'
import { QueryStates } from '@/components/query-states'
import { SegmentedControl } from '@/components/segmented-control'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { pageHelp } from '@/modules/help/content/page-help'
import { NotificationRow, useOpenNotification } from './notification-item'

/** How many notifications the bell's panel shows; "Lihat semua" opens the rest. */
export const PANEL_SIZE = 20

/**
 * "Tandai semua dibaca": marks read every unread notification up to the newest one shown, so one
 * that arrived in the meantime stays unread (PLT-04).
 */
export function useMarkAllRead() {
  const { t } = useTranslation('platform')
  const { t: tc } = useTranslation()
  const queryClient = useQueryClient()
  const mutation = useMarkAllNotificationsRead({
    mutation: {
      onSuccess: () => toast.success(t('notifications.markedAllRead')),
      onError: (error) => toast.error(problemMessage(tc, error)),
      onSettled: () => {
        void queryClient.invalidateQueries({ queryKey: getGetUnreadNotificationCountQueryKey() })
        void queryClient.invalidateQueries({ queryKey: getListNotificationsQueryKey() })
      },
    },
  })
  return {
    isPending: mutation.isPending,
    markAll: (shown: readonly NotificationItem[]) => {
      const newest = shown[0]
      if (newest) mutation.mutate({ data: { upTo: newest.createdAt } })
    },
  }
}

function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="grid gap-2" aria-busy="true">
      {Array.from({ length: rows }, (_, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
        <Skeleton key={index} className="h-16 w-full rounded-xl" />
      ))}
    </div>
  )
}

/** The bell's panel from 768 px: the latest 20, "Tandai semua dibaca" and "Lihat semua". */
export function NotificationPanel({ onNavigate }: { onNavigate: () => void }) {
  const { t } = useTranslation('platform')
  const query = useListNotifications({ limit: PANEL_SIZE })
  const open = useOpenNotification()
  const markAll = useMarkAllRead()
  const items = query.data?.data ?? []
  const anyUnread = items.some((item) => item.readAt === null)

  return (
    <div className="flex max-h-[70dvh] min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2 border-b px-4 py-2">
        <h2 className="text-base font-semibold">{t('notifications.title')}</h2>
        {anyUnread && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={markAll.isPending}
            onClick={() => markAll.markAll(items)}
          >
            <CheckCheckIcon aria-hidden="true" />
            {t('notifications.markAllRead')}
          </Button>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <QueryStates query={query} loading={<ListSkeleton rows={3} />} compact>
          {items.length === 0 ? (
            <EmptyState
              icon={BellOffIcon}
              title={t('notifications.empty')}
              className="m-4 border-0 py-8"
            />
          ) : (
            <ul aria-label={t('notifications.listLabel')} className="divide-y">
              {items.map((item) => (
                <NotificationRow
                  key={item.id}
                  notification={item}
                  onOpen={(notification) => {
                    onNavigate()
                    open(notification)
                  }}
                />
              ))}
            </ul>
          )}
        </QueryStates>
      </div>
      <div className="border-t p-2">
        <Button variant="ghost" className="w-full" asChild>
          <Link to="/notifications" onClick={onNavigate}>
            {t('notifications.seeAll')}
          </Link>
        </Button>
      </div>
    </div>
  )
}

export type NotificationFilter = 'all' | 'unread'

interface NotificationsPageProps {
  filter: NotificationFilter
  onFilterChange: (filter: NotificationFilter) => void
}

/**
 * "Notifikasi" (`/notifications`, PLT-04): one list across the group and every company the user
 * can open, newest first, with "Belum dibaca" and infinite scroll. Full screen on phones; from
 * 768 px the bell also opens a panel. "Pengaturan notifikasi" leads to the settings in the account
 * area, which are named apart from this list (owner decision, 2026-12-09).
 */
export function NotificationsPage({ filter, onFilterChange }: NotificationsPageProps) {
  const { t } = useTranslation('platform')
  const params = {
    unread: filter === 'unread' ? ListNotificationsUnread.true : undefined,
    limit: PANEL_SIZE,
  }
  const list = useCursorList({
    queryKey: getListNotificationsQueryKey(params),
    fetchPage: (cursor, signal) => listNotifications({ ...params, cursor }, { signal }),
  })
  const open = useOpenNotification()
  const markAll = useMarkAllRead()
  const items = list.items ?? []
  const anyUnread = items.some((item) => item.readAt === null)

  return (
    <>
      <PageHeader
        help={pageHelp.notifications}
        title={t('notifications.title')}
        description={t('notifications.description')}
        actions={
          <>
            {anyUnread && (
              <Button
                type="button"
                variant="outline"
                disabled={markAll.isPending}
                onClick={() => markAll.markAll(items)}
              >
                <CheckCheckIcon aria-hidden="true" />
                {t('notifications.markAllRead')}
              </Button>
            )}
            <Button asChild variant="outline">
              <Link to="/account/notifications">
                <SettingsIcon aria-hidden="true" />
                {t('notifications.settings.title')}
              </Link>
            </Button>
          </>
        }
      />
      <div className="grid max-w-2xl gap-4">
        <SegmentedControl
          label={t('notifications.filters.label')}
          value={filter}
          options={[
            { value: 'all', label: t('notifications.filters.all') },
            { value: 'unread', label: t('notifications.filters.unread') },
          ]}
          onValueChange={onFilterChange}
        />
        <QueryStates query={list} loading={<ListSkeleton />}>
          {items.length === 0 ? (
            filter === 'unread' ? (
              <EmptyState illustration="happy" title={t('notifications.emptyUnread')} />
            ) : (
              <EmptyState
                illustration="notification"
                title={t('notifications.empty')}
                description={t('notifications.emptyDescription')}
              />
            )
          ) : (
            <div className="grid gap-4">
              <List aria-label={t('notifications.listLabel')}>
                {items.map((item) => (
                  <NotificationRow key={item.id} notification={item} onOpen={open} />
                ))}
              </List>
              <LoadMore
                hasNextPage={list.hasNextPage}
                isFetchingNextPage={list.isFetchingNextPage}
                fetchNextPage={list.fetchNextPage}
              />
            </div>
          )}
        </QueryStates>
      </div>
    </>
  )
}
