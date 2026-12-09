import { Link } from '@tanstack/react-router'
import { SearchIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getListGroupUsersQueryKey, listGroupUsers } from '@/api/generated/endpoints/group/group'
import type { GroupUser, UserStatus } from '@/api/generated/model'
import { useCursorList } from '@/api/use-cursor-list'
import { Avatar } from '@/components/avatar'
import { EmptyState } from '@/components/empty-state'
import { type FilterChip, FilterChips, FilterSheet } from '@/components/filter-sheet'
import { List, ListItem } from '@/components/list'
import { PageHeader } from '@/components/page-header'
import { NoAccessState, QueryStates } from '@/components/query-states'
import { SegmentedControl } from '@/components/segmented-control'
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
import { relativeTime } from '@/modules/platform/audit/audit-range'
import { useCan } from '../permissions'
import { GroupUserDetail, UserStatusBadge } from './group-user-detail'
import { MfaStateBadge } from './group-user-mfa'

export interface GroupUsersSearch {
  q?: string
  status?: UserStatus
  /** OPS-05: only the users whose roles require 2FA and who have not set it up. */
  mfa?: 'required_missing'
  /** The user open in the desktop side panel. */
  user?: string
}

interface GroupUsersPageProps {
  search: GroupUsersSearch
  onSearchChange: (search: GroupUsersSearch) => void
}

const PAGE_SIZE = 30
type StatusFilter = UserStatus | 'all'
type MfaFilter = 'required_missing' | 'all'

interface Filters {
  status: StatusFilter
  mfa: MfaFilter
}

/**
 * Group users (IAM-04): every account of the group, searchable by name or email and filterable by
 * status. Cards on phones and tablets, which open the user's own page; a table with the user in a
 * side panel on desktop.
 */
export function GroupUsersPage(props: GroupUsersPageProps) {
  const { t } = useTranslation('iam')
  const can = useCan()
  if (!can('iam.user.read')) {
    return (
      <>
        <PageHeader help={pageHelp.groupUsers} title={t('groupUsers.title')} />
        <NoAccessState />
      </>
    )
  }
  return <GroupUsers {...props} />
}

function GroupUsers({ search, onSearchChange }: GroupUsersPageProps) {
  const { t, i18n } = useTranslation('iam')
  const { t: tc } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'id'
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const searchId = useId()
  const [text, setText] = useState(search.q ?? '')
  const debouncedText = useDebouncedValue(text.trim())
  const [filterOpen, setFilterOpen] = useState(false)
  const status: StatusFilter = search.status ?? 'all'
  const mfa: MfaFilter = search.mfa ?? 'all'
  const [draft, setDraft] = useState<Filters>({ status, mfa })

  useEffect(() => {
    if ((search.q ?? '') !== debouncedText) {
      onSearchChange({ ...search, q: debouncedText || undefined, user: undefined })
    }
  }, [debouncedText, search, onSearchChange])

  const params = { query: search.q, status: search.status, mfa: search.mfa, limit: PAGE_SIZE }
  const users = useCursorList({
    queryKey: getListGroupUsersQueryKey(params),
    fetchPage: (cursor, signal) => listGroupUsers({ ...params, cursor }, { signal }),
  })
  const items = users.items ?? []
  const filtered = Boolean(search.q || search.status || search.mfa)
  const applyFilters = (next: Partial<Filters>) => {
    const merged = { status, mfa, ...next }
    onSearchChange({
      ...search,
      status: merged.status === 'all' ? undefined : merged.status,
      mfa: merged.mfa === 'all' ? undefined : merged.mfa,
      user: undefined,
    })
  }
  const applyStatus = (next: StatusFilter) => applyFilters({ status: next })
  const statusLabel = (value: StatusFilter) =>
    value === 'all' ? tc('filters.all') : t(`groupUsers.status.${value}`)
  const statusControl = (value: StatusFilter, onChange: (next: StatusFilter) => void) => (
    <SegmentedControl
      label={t('groupUsers.statusFilter')}
      value={value}
      onValueChange={onChange}
      options={(['all', 'active', 'disabled'] as const).map((option) => ({
        value: option,
        label: statusLabel(option),
      }))}
    />
  )
  const mfaControl = (value: MfaFilter, onChange: (next: MfaFilter) => void) => (
    <SegmentedControl
      label={t('groupUsers.mfa.filter')}
      value={value}
      onValueChange={onChange}
      options={(['all', 'required_missing'] as const).map((option) => ({
        value: option,
        label: option === 'all' ? tc('filters.all') : t('groupUsers.mfa.filterChip'),
      }))}
    />
  )
  const chips: FilterChip[] = [
    ...(search.status
      ? [
          {
            id: 'status',
            label: t('groupUsers.statusChip', { value: statusLabel(search.status) }),
            onRemove: () => applyStatus('all'),
          },
        ]
      : []),
    ...(search.mfa
      ? [
          {
            id: 'mfa',
            label: `${t('groupUsers.mfa.filter')}: ${t('groupUsers.mfa.filterChip')}`,
            onRemove: () => applyFilters({ mfa: 'all' }),
          },
        ]
      : []),
  ]
  const lastLogin = (user: GroupUser) =>
    user.lastLoginAt
      ? t('groupUsers.lastLoginAgo', { time: relativeTime(user.lastLoginAt, language) })
      : t('groupUsers.neverSignedIn')

  const list = (
    <QueryStates
      query={users}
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
          title={filtered ? t('groupUsers.noResults') : t('groupUsers.empty')}
          description={filtered ? tc('states.searchHint') : undefined}
        />
      ) : (
        <div className="grid gap-4">
          {isDesktop ? (
            <div className="overflow-hidden rounded-xl border bg-card">
              <Table className="table-fixed">
                <TableHeader>
                  <TableRow>
                    <TableHead className="px-4">{t('groupUsers.columns.name')}</TableHead>
                    <TableHead className="w-32">{t('groupUsers.columns.status')}</TableHead>
                    <TableHead className="w-48">{t('groupUsers.mfa.column')}</TableHead>
                    <TableHead className="w-44 px-4">{t('groupUsers.columns.lastLogin')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((user) => (
                    <TableRow
                      key={user.id}
                      aria-current={search.user === user.id ? 'true' : undefined}
                      // The open user is marked with an accent edge, not a fill: badges keep
                      // their contrast (as in the audit log).
                      className="aria-[current=true]:shadow-[inset_3px_0_0_var(--primary)]"
                    >
                      <TableCell className="px-4">
                        <div className="flex min-w-0 items-center gap-3">
                          <Avatar name={user.fullName} size="sm" decorative />
                          <div className="grid min-w-0">
                            <Link
                              to="/group/users"
                              search={{ ...search, user: user.id }}
                              replace
                              className="truncate font-medium underline-offset-4 hover:underline"
                            >
                              {user.fullName}
                            </Link>
                            <span className="truncate text-xs text-muted-foreground">
                              {user.email}
                            </span>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <UserStatusBadge status={user.status} />
                      </TableCell>
                      <TableCell>
                        <MfaStateBadge state={user.mfa} />
                      </TableCell>
                      <TableCell className="truncate px-4 text-sm text-muted-foreground">
                        {/* The column says "Terakhir masuk": the time alone is enough. */}
                        {user.lastLoginAt
                          ? relativeTime(user.lastLoginAt, language)
                          : t('groupUsers.neverSignedIn')}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <List aria-label={t('groupUsers.list')}>
              {items.map((user) => (
                <ListItem
                  key={user.id}
                  leading={<Avatar name={user.fullName} decorative />}
                  title={user.fullName}
                  description={user.email}
                  meta={
                    <>
                      <UserStatusBadge status={user.status} />
                      {user.mfa === 'required_missing' && <MfaStateBadge state={user.mfa} />}
                      <span className="text-xs text-muted-foreground">{lastLogin(user)}</span>
                    </>
                  }
                  to="/group/users/$userId"
                  params={{ userId: user.id }}
                />
              ))}
            </List>
          )}
          {users.hasNextPage && (
            <Button
              type="button"
              variant="outline"
              className="justify-self-center"
              disabled={users.isFetchingNextPage}
              onClick={() => void users.fetchNextPage()}
            >
              {tc('actions.loadMore')}
            </Button>
          )}
        </div>
      )}
    </QueryStates>
  )

  return (
    <>
      <PageHeader
        help={pageHelp.groupUsers}
        title={t('groupUsers.title')}
        description={t('groupUsers.description')}
      />
      <div className="mb-4 grid gap-3">
        <div className="flex items-end gap-2 lg:gap-6">
          <div className="grid min-w-0 flex-1 gap-2 lg:max-w-sm">
            <Label htmlFor={searchId} className="sr-only lg:not-sr-only">
              {t('groupUsers.search')}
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
                placeholder={t('groupUsers.searchPlaceholder')}
                value={text}
                onChange={(event) => setText(event.target.value)}
                className="pl-9 lg:pl-8"
              />
            </div>
          </div>
          {isDesktop ? (
            <>
              {statusControl(status, applyStatus)}
              {mfaControl(mfa, (next) => applyFilters({ mfa: next }))}
            </>
          ) : (
            <FilterSheet
              open={filterOpen}
              onOpenChange={(open) => {
                if (open) setDraft({ status, mfa })
                setFilterOpen(open)
              }}
              activeCount={chips.length}
              onApply={() => {
                applyFilters(draft)
                setFilterOpen(false)
              }}
              onReset={() => setDraft({ status: 'all', mfa: 'all' })}
            >
              <div className="grid gap-5">
                {statusControl(draft.status, (next) => setDraft({ ...draft, status: next }))}
                {mfaControl(draft.mfa, (next) => setDraft({ ...draft, mfa: next }))}
              </div>
            </FilterSheet>
          )}
        </div>
        {!isDesktop && <FilterChips chips={chips} />}
      </div>
      {isDesktop && search.user ? (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
          <div className="min-w-0">{list}</div>
          <aside
            aria-label={t('groupUsers.detail')}
            className="min-w-0 rounded-xl border bg-card p-4 lg:sticky lg:top-(--sticky-top)"
          >
            <GroupUserDetail
              key={search.user}
              userId={search.user}
              variant="panel"
              onClose={() => onSearchChange({ ...search, user: undefined })}
            />
          </aside>
        </div>
      ) : (
        list
      )}
    </>
  )
}
