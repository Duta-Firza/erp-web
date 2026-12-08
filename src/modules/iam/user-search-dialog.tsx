import { keepPreviousData } from '@tanstack/react-query'
import { SearchIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useListGroupUsers } from '@/api/generated/endpoints/group/group'
import type { UserRef } from '@/api/generated/model'
import { Avatar } from '@/components/avatar'
import { EmptyState } from '@/components/empty-state'
import { List, ListItem } from '@/components/list'
import { QueryStates } from '@/components/query-states'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { StatusBadge } from '@/components/status-badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { useDebouncedValue } from '@/lib/use-debounced-value'

interface UserSearchDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  /** Users who cannot be picked (for example the current holders), shown with `excludedLabel`. */
  excludedUserIds?: readonly string[]
  excludedLabel?: string
  /** Called with the picked user. The dialog stays open while it runs; the caller closes it. */
  onSelect: (user: UserRef) => Promise<void> | void
}

/**
 * Picks an existing user by name or email (`GET /api/v1/group/users`, needs `iam.user.read`).
 * A bottom sheet on mobile, a dialog from 768px.
 */
export function UserSearchDialog({
  open,
  onOpenChange,
  title,
  description,
  excludedUserIds = [],
  excludedLabel,
  onSelect,
}: UserSearchDialogProps) {
  const { t } = useTranslation()
  const inputId = useId()
  const [query, setQuery] = useState('')
  const [pendingId, setPendingId] = useState<string>()
  const debouncedQuery = useDebouncedValue(query.trim())
  const users = useListGroupUsers(
    { query: debouncedQuery || undefined, limit: 20 },
    { query: { enabled: open, placeholderData: keepPreviousData } },
  )

  const pick = async (user: UserRef) => {
    setPendingId(user.id)
    try {
      await onSelect(user)
    } finally {
      setPendingId(undefined)
    }
  }

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setQuery('')
        onOpenChange(next)
      }}
      title={title}
      description={description}
    >
      <div className="grid min-w-0 gap-4">
        <div className="grid gap-2">
          <Label htmlFor={inputId}>{t('userSearch.label')}</Label>
          <div className="relative">
            <SearchIcon
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id={inputId}
              type="search"
              inputMode="search"
              autoComplete="off"
              placeholder={t('userSearch.placeholder')}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="pl-9 lg:pl-8"
            />
          </div>
        </div>
        <QueryStates
          compact
          query={users}
          loading={
            <div className="grid gap-2" aria-busy="true">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          }
        >
          {users.data && users.data.data.length === 0 ? (
            <EmptyState icon={SearchIcon} title={t('userSearch.empty')} className="py-8" />
          ) : (
            <List aria-label={t('userSearch.results')} aria-busy={users.isFetching}>
              {users.data?.data.map((user) => {
                const excluded = excludedUserIds.includes(user.id)
                const trailing = excluded ? (
                  <StatusBadge status="neutral">{excludedLabel}</StatusBadge>
                ) : user.status === 'disabled' ? (
                  <StatusBadge status="warning">{t('states.userDisabled')}</StatusBadge>
                ) : undefined
                return (
                  <ListItem
                    key={user.id}
                    leading={<Avatar name={user.fullName} size="md" decorative />}
                    title={user.fullName}
                    description={user.email}
                    trailing={trailing}
                    onClick={excluded || pendingId ? undefined : () => void pick(user)}
                    className={pendingId === user.id ? 'opacity-60' : undefined}
                  />
                )
              })}
            </List>
          )}
        </QueryStates>
      </div>
    </ResponsiveDialog>
  )
}
