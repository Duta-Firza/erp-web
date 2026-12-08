import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { KeyRoundIcon, UserCogIcon, UserPlusIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  getListRoleAssignmentsQueryKey,
  listRoleAssignments,
  useCreateRoleAssignment,
  useDeleteRoleAssignment,
} from '@/api/generated/endpoints/company/company'
import { getGetMeQueryKey } from '@/api/generated/endpoints/me/me'
import {
  AssignableCompanyRoleCode,
  type CompanyMemberRoles,
  type HeldCompanyRole,
  type MeCompany,
  type UserRef,
} from '@/api/generated/model'
import { problemMessage } from '@/api/problem-message'
import { useCursorList } from '@/api/use-cursor-list'
import { useActiveCompany } from '@/app/navigation'
import { Avatar } from '@/components/avatar'
import { ConfirmSheet } from '@/components/confirm-sheet'
import { EmptyState } from '@/components/empty-state'
import { FilterChips, FilterSheet } from '@/components/filter-sheet'
import { List, ListItem } from '@/components/list'
import { PageHeader } from '@/components/page-header'
import { NoAccessState, QueryStates } from '@/components/query-states'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { SegmentedControl } from '@/components/segmented-control'
import { StatusBadge } from '@/components/status-badge'
import { StickyActionBar } from '@/components/sticky-action-bar'
import { Button } from '@/components/ui/button'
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
import { useFormat } from '@/lib/format'
import { mediaQueries } from '@/lib/media'
import { useMediaQuery } from '@/lib/use-media-query'
import { pageHelp } from '@/modules/help/content/page-help'
import { useCan } from './permissions'
import { useMe } from './session'
import { UserSearchDialog } from './user-search-dialog'

export interface CompanyAccessSearch {
  role?: AssignableCompanyRoleCode
}

interface CompanyAccessPageProps {
  search: CompanyAccessSearch
  onSearchChange: (search: CompanyAccessSearch) => void
}

const assignableRoles = Object.values(AssignableCompanyRoleCode)

/** The earliest role assignment of a person: "since" in the list. */
function since(member: CompanyMemberRoles): string | undefined {
  return member.roles.map((role) => role.createdAt).sort()[0]
}

/**
 * Company access (IAM-05): who holds Company Admin or HR Admin in the active company, and (with
 * `iam.role_assignment.manage`) adding and removing those roles. Only members can receive a role.
 */
export function CompanyAccessPage({ search, onSearchChange }: CompanyAccessPageProps) {
  const { t } = useTranslation('iam')
  const company = useActiveCompany()
  const can = useCan()

  if (!company || !can('iam.role_assignment.read', company.id)) {
    return (
      <>
        <PageHeader help={pageHelp.companyAccess} title={t('companyAccess.title')} />
        <NoAccessState />
      </>
    )
  }
  return <CompanyAccess company={company} search={search} onSearchChange={onSearchChange} />
}

function CompanyAccess({
  company,
  search,
  onSearchChange,
}: CompanyAccessPageProps & { company: MeCompany }) {
  const { t } = useTranslation('iam')
  const { t: tc } = useTranslation()
  const can = useCan()
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const roleId = useId()
  const canManage = can('iam.role_assignment.manage', company.id)
  const [managing, setManaging] = useState<UserRef>()
  const [picking, setPicking] = useState(false)
  const [filterOpen, setFilterOpen] = useState(false)
  const [draftRole, setDraftRole] = useState<AssignableCompanyRoleCode | 'all'>(
    search.role ?? 'all',
  )

  const params = { roleCode: search.role, limit: 50 }
  const people = useCursorList({
    queryKey: getListRoleAssignmentsQueryKey(params),
    fetchPage: (cursor, signal) => listRoleAssignments({ ...params, cursor }, { signal }),
  })
  const items = people.items ?? []
  const setRole = (role: AssignableCompanyRoleCode | 'all') =>
    onSearchChange(role === 'all' ? {} : { role })

  const addButton = canManage && (
    <Button type="button" onClick={() => setPicking(true)}>
      <UserPlusIcon aria-hidden="true" />
      {t('companyAccess.add')}
    </Button>
  )
  const roleOptions = [
    { value: 'all' as const, label: tc('filters.all') },
    ...assignableRoles.map((role) => ({ value: role, label: tc(`roles.${role}`) })),
  ]

  return (
    <>
      <PageHeader
        help={pageHelp.companyAccess}
        title={t('companyAccess.title')}
        description={t('companyAccess.description')}
        actions={isDesktop ? addButton : undefined}
      />
      {!canManage && (
        <p className="mb-4 rounded-lg bg-info/12 px-3 py-2.5 text-sm font-medium text-info">
          {t('companyAccess.readOnly')}
        </p>
      )}

      <div className="mb-4 grid gap-3">
        {isDesktop ? (
          <div className="grid w-56 gap-2">
            <Label htmlFor={roleId}>{t('companyAccess.role')}</Label>
            <NativeSelect
              id={roleId}
              value={search.role ?? 'all'}
              onChange={(event) => setRole(event.target.value as AssignableCompanyRoleCode | 'all')}
            >
              {roleOptions.map((option) => (
                <NativeSelectOption key={option.value} value={option.value}>
                  {option.label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
        ) : (
          <>
            <div>
              <FilterSheet
                open={filterOpen}
                onOpenChange={(open) => {
                  if (open) setDraftRole(search.role ?? 'all')
                  setFilterOpen(open)
                }}
                activeCount={search.role ? 1 : 0}
                onApply={() => {
                  setRole(draftRole)
                  setFilterOpen(false)
                }}
                onReset={() => setDraftRole('all')}
              >
                <SegmentedControl
                  label={t('companyAccess.role')}
                  value={draftRole}
                  onValueChange={setDraftRole}
                  options={roleOptions}
                />
              </FilterSheet>
            </div>
            <FilterChips
              chips={
                search.role
                  ? [
                      {
                        id: 'role',
                        label: t('companyAccess.roleChip', { role: tc(`roles.${search.role}`) }),
                        onRemove: () => setRole('all'),
                      },
                    ]
                  : []
              }
            />
          </>
        )}
      </div>

      <QueryStates
        query={people}
        loading={
          <div className="grid gap-2" aria-busy="true">
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
          </div>
        }
      >
        {items.length === 0 ? (
          <EmptyState
            illustration={search.role ? 'search' : 'empty'}
            title={search.role ? t('companyAccess.noResults') : t('companyAccess.empty')}
            description={
              search.role ? tc('states.searchHint') : t('companyAccess.emptyDescription')
            }
          />
        ) : (
          <div className="grid gap-4">
            {isDesktop ? (
              <PeopleTable
                items={items}
                onManage={canManage ? (member) => setManaging(member.user) : undefined}
              />
            ) : (
              <PeopleList
                items={items}
                onManage={canManage ? (member) => setManaging(member.user) : undefined}
              />
            )}
            {people.hasNextPage && (
              <Button
                type="button"
                variant="outline"
                className="justify-self-center"
                disabled={people.isFetchingNextPage}
                onClick={() => void people.fetchNextPage()}
              >
                {tc('actions.loadMore')}
              </Button>
            )}
          </div>
        )}
      </QueryStates>
      {!isDesktop && addButton && <StickyActionBar>{addButton}</StickyActionBar>}

      {canManage && (
        <>
          <PersonPicker
            open={picking}
            onOpenChange={setPicking}
            onPick={(user) => {
              setPicking(false)
              setManaging(user)
            }}
          />
          <RoleSheet company={company} user={managing} onClose={() => setManaging(undefined)} />
        </>
      )}
    </>
  )
}

interface PeopleProps {
  items: CompanyMemberRoles[]
  /** Opens the role sheet; missing without `iam.role_assignment.manage`. */
  onManage?: (member: CompanyMemberRoles) => void
}

function useDisplayName() {
  const { t } = useTranslation()
  const me = useMe()
  return (user: UserRef) =>
    user.id === me?.user.id ? `${user.fullName} (${t('states.you')})` : user.fullName
}

/** Mobile and tablet: one card per person; tapping it opens the role sheet. */
function PeopleList({ items, onManage }: PeopleProps) {
  const { t } = useTranslation('iam')
  const { t: tc } = useTranslation()
  const displayName = useDisplayName()
  return (
    <List aria-label={t('companyAccess.list')}>
      {items.map((member) => (
        <ListItem
          key={member.user.id}
          leading={<Avatar name={member.user.fullName} decorative />}
          title={displayName(member.user)}
          description={member.roles.map((role) => tc(`roles.${role.roleCode}`)).join(' · ')}
          onClick={onManage ? () => onManage(member) : undefined}
        />
      ))}
    </List>
  )
}

/** Desktop: name, email, roles and since, with "Atur peran". */
function PeopleTable({ items, onManage }: PeopleProps) {
  const { t } = useTranslation('iam')
  const { t: tc } = useTranslation()
  const format = useFormat()
  const displayName = useDisplayName()
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <Table className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead className="px-4">{t('companyAccess.columns.name')}</TableHead>
            <TableHead>{t('companyAccess.columns.email')}</TableHead>
            <TableHead className="w-64">{t('companyAccess.columns.roles')}</TableHead>
            <TableHead className="w-32">{t('companyAccess.columns.since')}</TableHead>
            <TableHead className="w-40 px-4 text-right">
              <span className="sr-only">{t('companyAccess.columns.actions')}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((member) => {
            const first = since(member)
            return (
              <TableRow key={member.user.id}>
                <TableCell className="px-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={member.user.fullName} size="sm" decorative />
                    <span className="truncate font-medium">{displayName(member.user)}</span>
                  </div>
                </TableCell>
                <TableCell className="truncate text-muted-foreground">
                  {member.user.email}
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1.5">
                    {member.roles.map((role) => (
                      <StatusBadge key={role.id} status="info" icon={KeyRoundIcon}>
                        {tc(`roles.${role.roleCode}`)}
                      </StatusBadge>
                    ))}
                  </div>
                </TableCell>
                <TableCell className="tabular-nums">{first ? format.date(first) : '—'}</TableCell>
                <TableCell className="px-4 text-right">
                  {onManage && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-label={t('companyAccess.manageLabel', { name: member.user.fullName })}
                      onClick={() => onManage(member)}
                    >
                      <UserCogIcon aria-hidden="true" />
                      {t('companyAccess.manage')}
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}

interface PersonPickerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onPick: (user: UserRef) => void
}

/**
 * Who gets a role. Users who may search the whole group (`iam.user.read`) use the user search; the
 * API still refuses non-members (USER_NOT_MEMBER). Others pick from the company's members.
 */
function PersonPicker({ open, onOpenChange, onPick }: PersonPickerProps) {
  const { t } = useTranslation('iam')
  const can = useCan()
  const members = useCursorList({
    queryKey: getListRoleAssignmentsQueryKey({ limit: 100 }),
    fetchPage: (cursor, signal) => listRoleAssignments({ limit: 100, cursor }, { signal }),
    enabled: open,
  })

  if (can('iam.user.read')) {
    return (
      <UserSearchDialog
        open={open}
        onOpenChange={onOpenChange}
        title={t('companyAccess.pickTitle')}
        description={t('companyAccess.pickDescription')}
        onSelect={onPick}
      />
    )
  }
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('companyAccess.pickTitle')}
      description={t('companyAccess.pickDescription')}
    >
      <QueryStates query={members} loading={<Skeleton className="h-32 w-full rounded-xl" />}>
        <List aria-label={t('companyAccess.pickMembers')}>
          {(members.items ?? []).map((member) => (
            <ListItem
              key={member.user.id}
              leading={<Avatar name={member.user.fullName} decorative />}
              title={member.user.fullName}
              description={member.user.email}
              onClick={() => onPick(member.user)}
            />
          ))}
        </List>
      </QueryStates>
    </ResponsiveDialog>
  )
}

interface RoleSheetProps {
  company: MeCompany
  /** The person whose roles are shown; the sheet is closed without one. */
  user: UserRef | undefined
  onClose: () => void
}

/** One person's roles in the company, each with "Tambahkan" or "Cabut". */
function RoleSheet({ company, user, onClose }: RoleSheetProps) {
  const { t } = useTranslation('iam')
  const { t: tc } = useTranslation()
  const me = useMe()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const create = useCreateRoleAssignment()
  const remove = useDeleteRoleAssignment()
  const [revoking, setRevoking] = useState<HeldCompanyRole>()
  // The person's current roles, from the (refetched) unfiltered list.
  const all = useCursorList({
    queryKey: getListRoleAssignmentsQueryKey({ limit: 100 }),
    fetchPage: (cursor, signal) => listRoleAssignments({ limit: 100, cursor }, { signal }),
    enabled: user !== undefined,
  })
  const held = all.items?.find((member) => member.user.id === user?.id)?.roles ?? []
  const self = user?.id === me?.user.id

  // Role changes take effect on the next request; /me is refetched so the UI follows (IAM-05).
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: getListRoleAssignmentsQueryKey() }),
      queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() }),
    ])

  const grant = async (roleCode: AssignableCompanyRoleCode) => {
    if (!user) return
    try {
      await create.mutateAsync({ data: { userId: user.id, roleCode } })
      toast.success(
        t('companyAccess.granted', { user: user.fullName, role: tc(`roles.${roleCode}`) }),
      )
    } catch (error) {
      toast.error(problemMessage(tc, error))
    }
    await refresh()
  }

  const revoke = async (role: HeldCompanyRole) => {
    if (!user) return
    try {
      await remove.mutateAsync({ id: role.id })
      toast.success(
        t('companyAccess.revoked', { user: user.fullName, role: tc(`roles.${role.roleCode}`) }),
      )
    } catch (error) {
      toast.error(problemMessage(tc, error))
      return
    }
    await refresh()
    if (self && role.roleCode === 'company_admin') {
      // Without Company Admin, this page may no longer be available to us.
      onClose()
      await navigate({ to: '/$company', params: { company: company.code.toLowerCase() } })
    }
  }

  const busy = create.isPending || remove.isPending
  return (
    <>
      <ResponsiveDialog
        open={user !== undefined}
        onOpenChange={(open) => {
          if (!open) onClose()
        }}
        title={t('companyAccess.sheetTitle', { name: user?.fullName ?? '' })}
        description={t('companyAccess.sheetDescription', { company: company.displayName })}
      >
        <ul className="grid gap-3">
          {assignableRoles.map((roleCode) => {
            const role = held.find((candidate) => candidate.roleCode === roleCode)
            const label = tc(`roles.${roleCode}`)
            return (
              <li
                key={roleCode}
                className="flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    {label}
                    {role && <StatusBadge status="success">{t('companyAccess.held')}</StatusBadge>}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {t(`companyAccess.roleDescriptions.${roleCode}`)}
                  </p>
                </div>
                {role ? (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    aria-label={t('companyAccess.revokeLabel', { role: label })}
                    onClick={() => setRevoking(role)}
                  >
                    {t('companyAccess.revoke')}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    disabled={busy || all.isPending}
                    aria-label={t('companyAccess.grantLabel', { role: label })}
                    onClick={() => void grant(roleCode)}
                  >
                    {t('companyAccess.grant')}
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      </ResponsiveDialog>
      <ConfirmSheet
        open={revoking !== undefined}
        onOpenChange={(open) => {
          if (!open) setRevoking(undefined)
        }}
        title={t('companyAccess.revokeTitle', {
          role: revoking ? tc(`roles.${revoking.roleCode}`) : '',
        })}
        description={
          revoking && user
            ? self
              ? t('companyAccess.revokeSelfDescription', {
                  role: tc(`roles.${revoking.roleCode}`),
                  company: company.displayName,
                })
              : t('companyAccess.revokeDescription', {
                  user: user.fullName,
                  role: tc(`roles.${revoking.roleCode}`),
                  company: company.displayName,
                })
            : undefined
        }
        confirmLabel={t('companyAccess.revoke')}
        destructive
        onConfirm={() => {
          if (revoking) void revoke(revoking)
        }}
      />
    </>
  )
}
