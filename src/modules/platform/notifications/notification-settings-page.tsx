import { useQueryClient } from '@tanstack/react-query'
import { BellOffIcon, MonitorSmartphoneIcon, TrashIcon } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  getListMyNotificationPreferencesQueryKey,
  useListMyNotificationPreferences,
  useUpdateMyNotificationPreferences,
} from '@/api/generated/endpoints/notifications/notifications'
import type { NotificationPreference } from '@/api/generated/model'
import { problemMessage } from '@/api/problem-message'
import { EmptyState } from '@/components/empty-state'
import { List, ListItem } from '@/components/list'
import { PageHeader } from '@/components/page-header'
import { QueryStates } from '@/components/query-states'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { formatDate, formatLocale } from '@/lib/format'
import { pageHelp } from '@/modules/help/content/page-help'
import { DeviceIcon } from '@/modules/iam/sessions/session-device'
import { AccountBackLink } from '@/modules/people/account/account-layout'
import { relativeTime } from '@/modules/platform/audit/audit-range'
import { categoryIcon } from './notification-item'
import { PushDeviceCard } from './push-cards'
import { usePushDevice } from './use-push-device'

/** The order of the categories in the settings (PLT-04). */
const CATEGORY_ORDER = ['approvals', 'requests', 'attendance', 'leave', 'account']

/** The i18n key of a notification type: `approval.requested` → `approval_requested`. */
export function typeKey(type: string): string {
  return type.replace(/\./g, '_')
}

function groupByCategory(items: readonly NotificationPreference[]) {
  const groups = new Map<string, NotificationPreference[]>()
  for (const item of items) {
    const list = groups.get(item.category)
    if (list) list.push(item)
    else groups.set(item.category, [item])
  }
  const rank = (category: string) => {
    const index = CATEGORY_ORDER.indexOf(category)
    return index === -1 ? CATEGORY_ORDER.length : index
  }
  return [...groups].sort(([a], [b]) => rank(a) - rank(b))
}

interface ChannelSwitchProps {
  label: string
  channel: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  /** Always on and not changeable (OPS-05: the email of `account.security`). */
  locked?: boolean
  /** The hint that says why it is locked. */
  describedBy?: string
}

function ChannelSwitch({
  label,
  channel,
  checked,
  onCheckedChange,
  locked = false,
  describedBy,
}: ChannelSwitchProps) {
  const id = useId()
  return (
    <div className="flex min-h-11 items-center gap-2 lg:min-h-9">
      <label htmlFor={id} className="text-sm text-muted-foreground" aria-hidden="true">
        {channel}
      </label>
      <Switch
        id={id}
        aria-label={label}
        aria-describedby={describedBy}
        checked={locked || checked}
        disabled={locked}
        onCheckedChange={onCheckedChange}
      />
    </div>
  )
}

/** One type with its Email and Push switches; in-app is always on when the type has an entry. */
function PreferenceRow({
  item,
  onChange,
}: {
  item: NotificationPreference
  onChange: (change: { type: string; email?: boolean; push?: boolean }) => void
}) {
  const { t } = useTranslation('platform')
  const name = t(`notifications.settings.types.${typeKey(item.type)}`, { defaultValue: item.type })
  const lockedHintId = useId()
  return (
    <li className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <div className="min-w-0">
        <p className="text-sm font-medium text-pretty">{name}</p>
        <p className="text-sm text-muted-foreground">
          {item.inApp
            ? t('notifications.settings.alwaysInApp')
            : t('notifications.settings.noInApp')}
        </p>
        {item.email.locked && (
          <p id={lockedHintId} className="text-sm text-muted-foreground">
            {t('notifications.settings.emailLocked')}
          </p>
        )}
      </div>
      <div className="flex shrink-0 gap-6">
        <ChannelSwitch
          channel={t('notifications.settings.email')}
          label={t('notifications.settings.emailFor', { type: name })}
          checked={item.email.value}
          locked={item.email.locked}
          describedBy={item.email.locked ? lockedHintId : undefined}
          onCheckedChange={(email) => onChange({ type: item.type, email })}
        />
        <ChannelSwitch
          channel={t('notifications.settings.push')}
          label={t('notifications.settings.pushFor', { type: name })}
          checked={item.push.value}
          onCheckedChange={(push) => onChange({ type: item.type, push })}
        />
      </div>
    </li>
  )
}

/**
 * "Notifikasi" in the account area (`/account/notifications`, PLT-04): push on this device, the
 * Email and Push switches per type (saved at once, for every company), and the devices that
 * receive push.
 */
export function NotificationSettingsPage() {
  const { t, i18n } = useTranslation('platform')
  const { t: tc } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'id'
  const queryClient = useQueryClient()
  const preferences = useListMyNotificationPreferences()
  const device = usePushDevice()
  const queryKey = getListMyNotificationPreferencesQueryKey()
  const update = useUpdateMyNotificationPreferences({
    mutation: {
      // Saved at once: the switch moves first, and a failure puts it back.
      onMutate: async ({ data }) => {
        await queryClient.cancelQueries({ queryKey })
        const previous = queryClient.getQueryData<NotificationPreference[]>(queryKey)
        queryClient.setQueryData<NotificationPreference[]>(queryKey, (items) =>
          items?.map((item) => {
            const change = data.items.find((candidate) => candidate.type === item.type)
            if (!change) return item
            return {
              ...item,
              email: { ...item.email, value: change.email ?? item.email.value },
              push: { ...item.push, value: change.push ?? item.push.value },
            }
          }),
        )
        return { previous }
      },
      onSuccess: () => toast.success(t('notifications.settings.saved')),
      onError: (error, _variables, context) => {
        if (context?.previous) queryClient.setQueryData(queryKey, context.previous)
        toast.error(problemMessage(tc, error))
      },
      onSettled: () => void queryClient.invalidateQueries({ queryKey }),
    },
  })
  const devices = device.subscriptions.data ?? []

  return (
    <>
      <AccountBackLink />
      <PageHeader
        help={pageHelp.notificationSettings}
        title={t('notifications.settings.title')}
        description={t('notifications.settings.description')}
      />
      <div className="grid max-w-3xl gap-8">
        <PushDeviceCard device={device} />

        <QueryStates
          query={preferences}
          loading={<Skeleton className="h-64 w-full rounded-xl" aria-busy="true" />}
        >
          {(preferences.data ?? []).length === 0 ? (
            <EmptyState icon={BellOffIcon} title={t('notifications.settings.empty')} />
          ) : (
            groupByCategory(preferences.data ?? []).map(([category, items]) => {
              const Icon = categoryIcon(category)
              return (
                <section
                  key={category}
                  aria-labelledby={`notification-category-${category}`}
                  className="grid gap-3"
                >
                  <h2
                    id={`notification-category-${category}`}
                    className="flex items-center gap-2 text-base font-semibold"
                  >
                    <Icon className="size-5 text-muted-foreground" aria-hidden="true" />
                    {t(`notifications.categories.${category}`, { defaultValue: category })}
                  </h2>
                  <ul className="divide-y overflow-hidden rounded-xl border bg-card">
                    {items.map((item) => (
                      <PreferenceRow
                        key={item.type}
                        item={item}
                        onChange={(change) => update.mutate({ data: { items: [change] } })}
                      />
                    ))}
                  </ul>
                </section>
              )
            })
          )}
        </QueryStates>

        {device.state !== 'server-disabled' && devices.length > 0 && (
          <section aria-labelledby="push-devices" className="grid gap-3">
            <h2 id="push-devices" className="flex items-center gap-2 text-base font-semibold">
              <MonitorSmartphoneIcon className="size-5 text-muted-foreground" aria-hidden="true" />
              {t('notifications.push.devices')}
            </h2>
            <List>
              {devices.map((subscription) => {
                const label = subscription.device.label ?? t('notifications.push.unknownDevice')
                const details = [
                  t('notifications.push.since', {
                    date: formatDate(subscription.createdAt, language),
                  }),
                  subscription.lastSuccessAt &&
                    t('notifications.push.lastSuccess', {
                      date: relativeTime(subscription.lastSuccessAt, formatLocale(language)),
                    }),
                ]
                  .filter(Boolean)
                  .join(' · ')
                return (
                  <ListItem
                    key={subscription.id}
                    leading={
                      <DeviceIcon device={{ ...subscription.device, browser: null, os: null }} />
                    }
                    title={label}
                    description={details}
                    meta={
                      subscription.current && (
                        <StatusBadge status="info">
                          {t('notifications.push.thisDevice')}
                        </StatusBadge>
                      )
                    }
                    trailing={
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={t('notifications.push.removeLabel', { device: label })}
                        onClick={() => void device.remove(subscription.id)}
                      >
                        <TrashIcon aria-hidden="true" />
                      </Button>
                    }
                  />
                )
              })}
            </List>
          </section>
        )}
      </div>
    </>
  )
}
