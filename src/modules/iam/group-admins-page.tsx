import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { UserMinusIcon, UserPlusIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  getListGroupRoleAssignmentsQueryKey,
  listGroupRoleAssignments,
  useCreateGroupRoleAssignment,
  useDeleteGroupRoleAssignment,
} from '@/api/generated/endpoints/group/group'
import { getGetMeQueryKey } from '@/api/generated/endpoints/me/me'
import type { GroupRoleAssignment, UserRef } from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { useCursorList } from '@/api/use-cursor-list'
import { Avatar } from '@/components/avatar'
import { ConfirmSheet } from '@/components/confirm-sheet'
import { EmptyState } from '@/components/empty-state'
import { List, ListItem } from '@/components/list'
import { PageHeader } from '@/components/page-header'
import { NoAccessState, QueryStates } from '@/components/query-states'
import { StatusBadge } from '@/components/status-badge'
import { StickyActionBar } from '@/components/sticky-action-bar'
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
import { useCan } from './permissions'
import { useMe } from './session'
import { UserSearchDialog } from './user-search-dialog'

const SUPER_ADMIN = 'group_super_admin'
const params = { roleCode: SUPER_ADMIN, limit: 100 } as const

/** Group admins (IAM-05): who holds the Group Super Admin role, with add and remove. */
export function GroupAdminsPage() {
  const { t } = useTranslation('iam')
  const { t: tc } = useTranslation()
  const can = useCan()
  const me = useMe()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState<GroupRoleAssignment>()
  const create = useCreateGroupRoleAssignment()
  const remove = useDeleteGroupRoleAssignment()

  const admins = useCursorList({
    queryKey: getListGroupRoleAssignmentsQueryKey(params),
    fetchPage: (cursor, signal) => listGroupRoleAssignments({ ...params, cursor }, { signal }),
  })
  const items = admins.items ?? []
  const lastAdmin = items.length === 1 && !admins.hasNextPage
  const canAddUsers = can('iam.user.read')

  // Role changes take effect on the next request; /me is refetched so the UI follows (IAM-05).
  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: getListGroupRoleAssignmentsQueryKey() }),
      queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() }),
    ])
  }

  const onAdd = async (user: UserRef) => {
    try {
      await create.mutateAsync({ data: { userId: user.id, roleCode: SUPER_ADMIN } })
      toast.success(t('groupAdmins.added', { name: user.fullName }))
      setAdding(false)
    } catch (error) {
      toast.error(problemMessage(tc, error))
    }
    await refresh()
  }

  const onRemove = async (assignment: GroupRoleAssignment) => {
    const self = assignment.user.id === me?.user.id
    try {
      await remove.mutateAsync({ id: assignment.id })
      toast.success(t('groupAdmins.removed', { name: assignment.user.fullName }))
    } catch (error) {
      if (!(isApiProblem(error) && error.code === 'NOT_FOUND')) {
        toast.error(problemMessage(tc, error))
        return
      }
    }
    await refresh()
    if (self) await navigate({ to: '/' })
  }

  if (!can('iam.group_role_assignment.manage')) {
    return (
      <>
        <PageHeader title={t('groupAdmins.title')} />
        <NoAccessState />
      </>
    )
  }

  const addButton = canAddUsers && (
    <Button type="button" onClick={() => setAdding(true)}>
      <UserPlusIcon aria-hidden="true" />
      {t('groupAdmins.add')}
    </Button>
  )

  return (
    <>
      <PageHeader
        title={t('groupAdmins.title')}
        description={t('groupAdmins.description')}
        actions={isDesktop ? addButton : undefined}
      />
      <QueryStates
        query={admins}
        loading={
          <div className="grid gap-2" aria-busy="true">
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
          </div>
        }
      >
        {items.length === 0 ? (
          <EmptyState
            illustration="empty"
            title={t('groupAdmins.empty')}
            description={t('groupAdmins.emptyDescription')}
          />
        ) : (
          <div className="grid gap-4">
            {isDesktop ? (
              <AdminTable items={items} lastAdmin={lastAdmin} onRemove={setRemoving} />
            ) : (
              <AdminList items={items} lastAdmin={lastAdmin} onRemove={setRemoving} />
            )}
            {lastAdmin && (
              <p className="text-sm text-muted-foreground">{t('groupAdmins.lastAdmin')}</p>
            )}
            {admins.hasNextPage && (
              <Button
                type="button"
                variant="outline"
                className="justify-self-center"
                disabled={admins.isFetchingNextPage}
                onClick={() => void admins.fetchNextPage()}
              >
                {tc('actions.loadMore')}
              </Button>
            )}
          </div>
        )}
      </QueryStates>
      {!isDesktop && addButton && <StickyActionBar>{addButton}</StickyActionBar>}

      <UserSearchDialog
        open={adding}
        onOpenChange={setAdding}
        title={t('groupAdmins.addTitle')}
        description={t('groupAdmins.addDescription')}
        excludedUserIds={items.map((item) => item.user.id)}
        excludedLabel={t('groupAdmins.alreadyAdmin')}
        onSelect={onAdd}
      />
      <ConfirmSheet
        open={removing !== undefined}
        onOpenChange={(open) => {
          if (!open) setRemoving(undefined)
        }}
        title={t('groupAdmins.removeTitle')}
        description={
          removing?.user.id === me?.user.id
            ? t('groupAdmins.removeSelfDescription')
            : t('groupAdmins.removeDescription', { name: removing?.user.fullName ?? '' })
        }
        confirmLabel={t('groupAdmins.remove')}
        destructive
        onConfirm={() => {
          if (removing) void onRemove(removing)
        }}
      />
    </>
  )
}

interface AdminCollectionProps {
  items: GroupRoleAssignment[]
  lastAdmin: boolean
  onRemove: (assignment: GroupRoleAssignment) => void
}

function UserName({ user }: { user: UserRef }) {
  const { t } = useTranslation()
  const me = useMe()
  return (
    <>
      {user.fullName}
      {user.id === me?.user.id && ` (${t('states.you')})`}
    </>
  )
}

/** Mobile and tablet: a card list. */
function AdminList({ items, lastAdmin, onRemove }: AdminCollectionProps) {
  const { t } = useTranslation('iam')
  const { t: tc } = useTranslation()
  const format = useFormat()
  const me = useMe()

  return (
    <List>
      {items.map((assignment) => {
        const { user } = assignment
        const name =
          user.id === me?.user.id ? `${user.fullName} (${tc('states.you')})` : user.fullName
        return (
          <ListItem
            key={assignment.id}
            leading={<Avatar name={user.fullName} decorative />}
            title={name}
            description={`${user.email} · ${tc('states.since', { date: format.date(assignment.createdAt) })}`}
            trailing={
              <div className="flex items-center gap-1">
                {user.status === 'disabled' && (
                  <StatusBadge status="warning">{tc('states.userDisabled')}</StatusBadge>
                )}
                {!lastAdmin && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t('groupAdmins.removeLabel', { name: user.fullName })}
                    onClick={() => onRemove(assignment)}
                  >
                    <UserMinusIcon />
                  </Button>
                )}
              </div>
            }
          />
        )
      })}
    </List>
  )
}

/** Desktop: a table. */
function AdminTable({ items, lastAdmin, onRemove }: AdminCollectionProps) {
  const { t } = useTranslation('iam')
  const { t: tc } = useTranslation()
  const format = useFormat()

  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="px-4">{t('groupAdmins.columns.name')}</TableHead>
            <TableHead>{t('groupAdmins.columns.email')}</TableHead>
            <TableHead>{t('groupAdmins.columns.since')}</TableHead>
            <TableHead className="px-4 text-right">
              <span className="sr-only">{t('groupAdmins.columns.actions')}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((assignment) => (
            <TableRow key={assignment.id}>
              <TableCell className="px-4">
                <div className="flex items-center gap-3">
                  <Avatar name={assignment.user.fullName} size="sm" decorative />
                  <span className="font-medium">
                    <UserName user={assignment.user} />
                  </span>
                  {assignment.user.status === 'disabled' && (
                    <StatusBadge status="warning">{tc('states.userDisabled')}</StatusBadge>
                  )}
                </div>
              </TableCell>
              <TableCell className="text-muted-foreground">{assignment.user.email}</TableCell>
              <TableCell className="tabular-nums">{format.date(assignment.createdAt)}</TableCell>
              <TableCell className="px-4 text-right">
                {!lastAdmin && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label={t('groupAdmins.removeLabel', { name: assignment.user.fullName })}
                    onClick={() => onRemove(assignment)}
                  >
                    <UserMinusIcon aria-hidden="true" />
                    {t('groupAdmins.remove')}
                  </Button>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
