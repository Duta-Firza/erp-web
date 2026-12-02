import { useQueryClient } from '@tanstack/react-query'
import { UserMinusIcon, UserPlusIcon, UsersIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  getListCompanyAdminsQueryKey,
  listCompanyAdmins,
  useAssignCompanyAdmin,
  useRemoveCompanyAdmin,
} from '@/api/generated/endpoints/group/group'
import { getGetMeQueryKey } from '@/api/generated/endpoints/me/me'
import type { Company, CompanyAdmin, UserRef } from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { useCursorList } from '@/api/use-cursor-list'
import { Avatar } from '@/components/avatar'
import { ConfirmSheet } from '@/components/confirm-sheet'
import { EmptyState } from '@/components/empty-state'
import { List, ListItem } from '@/components/list'
import { QueryStates } from '@/components/query-states'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useFormat } from '@/lib/format'
import { useCan } from '@/modules/iam/permissions'
import { useMe } from '@/modules/iam/session'
import { UserSearchDialog } from '@/modules/iam/user-search-dialog'

/** The Company Admins of a company (ORG-02), with assign (user search) and remove. */
export function CompanyAdmins({ company }: { company: Company }) {
  const { t } = useTranslation('org')
  const { t: tc } = useTranslation()
  const format = useFormat()
  const can = useCan()
  const me = useMe()
  const queryClient = useQueryClient()
  const [assigning, setAssigning] = useState(false)
  const [removing, setRemoving] = useState<CompanyAdmin>()
  const assign = useAssignCompanyAdmin()
  const remove = useRemoveCompanyAdmin()
  const params = { limit: 100 }
  const admins = useCursorList({
    queryKey: getListCompanyAdminsQueryKey(company.id, params),
    fetchPage: (cursor, signal) => listCompanyAdmins(company.id, { ...params, cursor }, { signal }),
  })
  const items = admins.items ?? []
  const lastAdmin = items.length === 1 && !admins.hasNextPage

  // The assigned user's switcher changes with their next /me; ours too, when we assign ourselves.
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: getListCompanyAdminsQueryKey(company.id) }),
      queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() }),
    ])

  const onAssign = async (user: UserRef) => {
    try {
      await assign.mutateAsync({ id: company.id, data: { userId: user.id } })
      toast.success(
        t('companies.admins.assigned', { user: user.fullName, company: company.displayName }),
      )
      setAssigning(false)
    } catch (error) {
      toast.error(problemMessage(tc, error))
    }
    await refresh()
  }

  const onRemove = async (admin: CompanyAdmin) => {
    try {
      await remove.mutateAsync({ id: company.id, userId: admin.user.id })
      toast.success(t('companies.admins.removed', { user: admin.user.fullName }))
    } catch (error) {
      if (!(isApiProblem(error) && error.code === 'NOT_FOUND')) {
        toast.error(problemMessage(tc, error))
        return
      }
    }
    await refresh()
  }

  const assignButton = can('iam.user.read') && (
    <Button type="button" onClick={() => setAssigning(true)}>
      <UserPlusIcon aria-hidden="true" />
      {t('companies.admins.assign')}
    </Button>
  )

  return (
    <div className="grid gap-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <p className="text-sm text-muted-foreground">{t('companies.admins.description')}</p>
        {items.length > 0 && assignButton}
      </div>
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
            icon={UsersIcon}
            title={t('companies.admins.empty')}
            description={t('companies.admins.emptyDescription')}
            action={assignButton}
          />
        ) : (
          <List>
            {items.map((admin) => {
              const self = admin.user.id === me?.user.id
              return (
                <ListItem
                  key={admin.assignmentId}
                  leading={<Avatar name={admin.user.fullName} decorative />}
                  title={
                    self ? `${admin.user.fullName} (${tc('states.you')})` : admin.user.fullName
                  }
                  description={`${admin.user.email} · ${tc('states.since', { date: format.date(admin.createdAt) })}`}
                  trailing={
                    <div className="flex items-center gap-1">
                      {admin.user.status === 'disabled' && (
                        <StatusBadge status="warning">{tc('states.userDisabled')}</StatusBadge>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={t('companies.admins.removeLabel', {
                          name: admin.user.fullName,
                        })}
                        onClick={() => setRemoving(admin)}
                      >
                        <UserMinusIcon />
                      </Button>
                    </div>
                  }
                />
              )
            })}
          </List>
        )}
      </QueryStates>

      <UserSearchDialog
        open={assigning}
        onOpenChange={setAssigning}
        title={t('companies.admins.assignTitle')}
        description={t('companies.admins.assignDescription', { name: company.displayName })}
        excludedUserIds={items.map((admin) => admin.user.id)}
        excludedLabel={t('companies.admins.alreadyAdmin')}
        onSelect={onAssign}
      />
      <ConfirmSheet
        open={removing !== undefined}
        onOpenChange={(open) => {
          if (!open) setRemoving(undefined)
        }}
        title={t('companies.admins.removeTitle')}
        description={
          removing
            ? lastAdmin
              ? t('companies.admins.removeLastWarning', {
                  user: removing.user.fullName,
                  company: company.displayName,
                })
              : t('companies.admins.removeDescription', {
                  user: removing.user.fullName,
                  company: company.displayName,
                })
            : undefined
        }
        confirmLabel={t('companies.admins.remove')}
        destructive
        onConfirm={() => {
          if (removing) void onRemove(removing)
        }}
      />
    </div>
  )
}
