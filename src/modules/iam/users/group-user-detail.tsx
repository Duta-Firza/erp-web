import { useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  ArrowLeftIcon,
  BanIcon,
  CircleCheckIcon,
  LogOutIcon,
  SettingsIcon,
  ShieldOffIcon,
  TriangleAlertIcon,
  UserXIcon,
  XIcon,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  getGetGroupUserQueryKey,
  getListGroupUsersQueryKey,
  useDisableGroupUser,
  useEnableGroupUser,
  useGetGroupUser,
  useRevokeGroupUserSessions,
} from '@/api/generated/endpoints/group/group'
import type { GroupUserDetail as GroupUserDetailData, UserStatus } from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { Avatar } from '@/components/avatar'
import { ConfirmSheet } from '@/components/confirm-sheet'
import { EmptyState } from '@/components/empty-state'
import { List, ListItem } from '@/components/list'
import { PageHeader } from '@/components/page-header'
import { QueryStates } from '@/components/query-states'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDateTime } from '@/lib/format'
import { mediaQueries } from '@/lib/media'
import { refetchOnImageError } from '@/lib/presigned-image'
import { useDocumentTitle } from '@/lib/use-document-title'
import { useMediaQuery } from '@/lib/use-media-query'
import { useCan } from '../permissions'
import { useMe } from '../session'
import { DeviceIcon, deviceLabel, sessionDescription, signedInAt } from '../sessions/session-device'
import { type GroupUserMfaState, MfaStateBadge, ResetMfaSheet } from './group-user-mfa'

/** "Aktif" or "Nonaktif" (IAM-04), with colour, icon and words. */
export function UserStatusBadge({ status }: { status: UserStatus }) {
  const { t } = useTranslation('iam')
  return status === 'active' ? (
    <StatusBadge status="success" icon={CircleCheckIcon}>
      {t('groupUsers.status.active')}
    </StatusBadge>
  ) : (
    <StatusBadge status="danger" icon={BanIcon}>
      {t('groupUsers.status.disabled')}
    </StatusBadge>
  )
}

interface GroupUserDetailProps {
  userId: string
  /** `page`: its own screen (a heading and a way back). `panel`: beside the desktop table. */
  variant: 'page' | 'panel'
  /** Closes the desktop panel. */
  onClose?: () => void
}

/**
 * A user as the Group Super Admin sees them (IAM-04): status, last login, 2FA state (OPS-05),
 * companies with roles and employment, active sessions, and the actions "Keluarkan dari semua
 * sesi", "Reset 2FA", "Nonaktifkan akun" and "Aktifkan akun", each confirmed first (in a bottom
 * sheet on phones).
 */
export function GroupUserDetail({ userId, variant, onClose }: GroupUserDetailProps) {
  const { t } = useTranslation('iam')
  const user = useGetGroupUser(userId)
  const notFound = isApiProblem(user.error) && user.error.status === 404

  const back =
    variant === 'page' ? (
      <Button variant="ghost" className="-ml-3 mb-2 text-muted-foreground" asChild>
        <Link to="/group/users">
          <ArrowLeftIcon aria-hidden="true" />
          {t('groupUsers.title')}
        </Link>
      </Button>
    ) : (
      <div className="-mt-1 -mr-2 flex justify-end">
        <Button type="button" variant="ghost" size="icon" onClick={onClose}>
          <XIcon aria-hidden="true" />
          <span className="sr-only">{t('groupUsers.closeDetail')}</span>
        </Button>
      </div>
    )

  if (user.data) {
    return (
      <>
        {back}
        <Detail user={user.data} variant={variant} onImageError={refetchOnImageError(user)} />
      </>
    )
  }
  return (
    <>
      {back}
      {notFound ? (
        <>
          {variant === 'page' && <PageHeader title={t('groupUsers.notFound')} />}
          <EmptyState icon={UserXIcon} title={t('groupUsers.notFound')} />
        </>
      ) : (
        <QueryStates
          query={user}
          loading={
            <div className="grid gap-4" aria-busy="true">
              <Skeleton className="h-16 w-2/3 rounded-xl" />
              <Skeleton className="h-40 w-full rounded-xl" />
            </div>
          }
        >
          {null}
        </QueryStates>
      )}
    </>
  )
}

type PendingAction = 'revoke' | 'disable' | 'enable'

/** The browser tab's title, for the page variant only (the panel keeps the list's). */
function DocumentTitle({ title }: { title: string }) {
  useDocumentTitle(title)
  return null
}

function Detail({
  user,
  variant,
  onImageError,
}: {
  user: GroupUserDetailData
  variant: 'page' | 'panel'
  onImageError: () => void
}) {
  const { t, i18n } = useTranslation('iam')
  const { t: tc } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'id'
  const can = useCan()
  const me = useMe()
  const queryClient = useQueryClient()
  const isMobile = !useMediaQuery(mediaQueries.md)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [pending, setPending] = useState<PendingAction>()
  const [resettingMfa, setResettingMfa] = useState(false)
  const revoke = useRevokeGroupUserSessions()
  const disable = useDisableGroupUser()
  const enable = useEnableGroupUser()
  const busy = revoke.isPending || disable.isPending || enable.isPending
  const canManage = can('iam.user.manage')
  const isSelf = me?.user.id === user.id
  const mfaState: GroupUserMfaState = user.mfa.enabled
    ? 'enabled'
    : user.mfa.required
      ? 'required_missing'
      : 'off'
  // OPS-05: only an active 2FA of someone else can be reset.
  const canResetMfa = can('iam.user_mfa.reset') && user.mfa.enabled && !isSelf
  const name = user.fullName
  const Heading = variant === 'page' ? 'h1' : 'h2'

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: getGetGroupUserQueryKey(user.id) }),
      queryClient.invalidateQueries({ queryKey: getListGroupUsersQueryKey() }),
    ])

  const run = async (action: PendingAction) => {
    try {
      if (action === 'revoke') {
        const { revoked } = await revoke.mutateAsync({ id: user.id })
        toast.success(t('groupUsers.revokedAll', { name, count: revoked }))
      } else if (action === 'disable') {
        await disable.mutateAsync({ id: user.id })
        toast.success(t('groupUsers.disabled', { name }))
      } else {
        await enable.mutateAsync({ id: user.id })
        toast.success(t('groupUsers.enabled', { name }))
      }
    } catch (error) {
      if (isApiProblem(error) && error.code === 'CANNOT_DISABLE_SELF') {
        toast.error(t('groupUsers.cannotDisableSelf'))
      } else if (isApiProblem(error) && error.code === 'LAST_SUPER_ADMIN') {
        toast.error(t('groupUsers.lastSuperAdmin'))
      } else {
        toast.error(problemMessage(tc, error))
      }
    }
    await refresh()
  }

  const hasActions =
    canResetMfa ||
    (canManage &&
      (user.sessions.length > 0 ||
        (user.status === 'active' && !isSelf) ||
        user.status === 'disabled'))
  const actionButtons = hasActions && (
    <div className="grid gap-2 md:flex md:flex-wrap">
      {canManage && user.sessions.length > 0 && (
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => {
            setSheetOpen(false)
            setPending('revoke')
          }}
        >
          <LogOutIcon aria-hidden="true" />
          {t('groupUsers.revokeAll')}
        </Button>
      )}
      {canResetMfa && (
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => {
            setSheetOpen(false)
            setResettingMfa(true)
          }}
        >
          <ShieldOffIcon aria-hidden="true" />
          {t('groupUsers.mfa.reset')}
        </Button>
      )}
      {canManage && user.status === 'active' && !isSelf && (
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => {
            setSheetOpen(false)
            setPending('disable')
          }}
        >
          <BanIcon aria-hidden="true" />
          {t('groupUsers.disable')}
        </Button>
      )}
      {canManage && user.status === 'disabled' && (
        <Button
          type="button"
          disabled={busy}
          onClick={() => {
            setSheetOpen(false)
            setPending('enable')
          }}
        >
          <CircleCheckIcon aria-hidden="true" />
          {t('groupUsers.enable')}
        </Button>
      )}
    </div>
  )

  const confirm =
    pending &&
    {
      revoke: {
        title: t('groupUsers.revokeAllTitle', { name }),
        description: t('groupUsers.revokeAllDescription', { name }),
        label: t('groupUsers.revokeAll'),
      },
      disable: {
        title: t('groupUsers.disableTitle', { name }),
        description: t('groupUsers.disableDescription', { name }),
        label: t('groupUsers.disable'),
      },
      enable: {
        title: t('groupUsers.enableTitle', { name }),
        description: t('groupUsers.enableDescription', { name }),
        label: t('groupUsers.enable'),
      },
    }[pending]

  return (
    <div className="grid gap-6">
      {variant === 'page' && <DocumentTitle title={name} />}
      <div className="flex min-w-0 flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <Avatar
            name={name}
            src={user.avatarUrl}
            onImageError={onImageError}
            size="lg"
            decorative
          />
          <div className="min-w-0 space-y-1">
            <Heading
              className={
                variant === 'page'
                  ? 'text-2xl font-semibold tracking-tight break-words md:text-3xl'
                  : 'text-lg font-semibold break-words'
              }
            >
              {name}
            </Heading>
            <p className="truncate text-sm text-muted-foreground">{user.email}</p>
            <p className="flex flex-wrap items-center gap-2">
              <UserStatusBadge status={user.status} />
              {user.groupRoles.map((role) => (
                <StatusBadge key={role} status="info">
                  {tc(`roles.${role}`)}
                </StatusBadge>
              ))}
              {isSelf && <StatusBadge status="neutral">{tc('states.you')}</StatusBadge>}
            </p>
          </div>
        </div>
        {hasActions &&
          (isMobile && variant === 'page' ? (
            <ResponsiveDialog
              open={sheetOpen}
              onOpenChange={setSheetOpen}
              title={t('groupUsers.actions', { name })}
              trigger={
                <Button type="button" variant="outline" className="w-full">
                  <SettingsIcon aria-hidden="true" />
                  {t('groupUsers.manage')}
                </Button>
              }
            >
              {actionButtons}
            </ResponsiveDialog>
          ) : (
            variant === 'page' && actionButtons
          ))}
      </div>
      {variant === 'panel' && actionButtons}

      {/* OPS-05: nobody can reset the only Group Super Admin's 2FA in the app. */}
      {isSelf && user.mfa.viewerIsLastSuperAdmin && (
        <p className="flex items-start gap-2 rounded-lg bg-warning/12 px-3 py-2.5 text-sm font-medium text-warning">
          <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{t('groupUsers.mfa.lastAdmin')}</span>
        </p>
      )}

      <Card>
        <CardContent>
          <dl className="grid gap-3 text-sm">
            <div className="flex min-w-0 justify-between gap-4">
              <dt className="text-muted-foreground">{t('groupUsers.lastLogin')}</dt>
              <dd className="text-right">
                {user.lastLoginAt
                  ? formatDateTime(user.lastLoginAt, language)
                  : t('groupUsers.neverSignedIn')}
              </dd>
            </div>
            <div className="flex min-w-0 justify-between gap-4">
              <dt className="text-muted-foreground">{t('groupUsers.createdAt')}</dt>
              <dd className="text-right">{formatDateTime(user.createdAt, language)}</dd>
            </div>
            <div className="flex min-w-0 items-center justify-between gap-4">
              <dt className="text-muted-foreground">{t('groupUsers.mfa.label')}</dt>
              <dd className="text-right">
                <MfaStateBadge state={mfaState} />
              </dd>
            </div>
            {user.phone && (
              <div className="flex min-w-0 justify-between gap-4">
                <dt className="text-muted-foreground">{t('groupUsers.phone')}</dt>
                <dd className="text-right tabular-nums">{user.phone}</dd>
              </div>
            )}
          </dl>
        </CardContent>
      </Card>

      <section aria-labelledby={`user-companies-${user.id}`} className="grid gap-3">
        <h2 id={`user-companies-${user.id}`} className="text-base font-semibold">
          {t('groupUsers.companies')}
        </h2>
        {user.companies.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('groupUsers.noCompanies')}</p>
        ) : (
          <List>
            {user.companies.map(({ company, roles, employment }) => (
              <ListItem
                key={company.id}
                title={`${company.code} · ${company.displayName}`}
                description={
                  employment
                    ? [
                        employment.employeeNo,
                        employment.primaryPositionTitle,
                        employment.departmentName,
                      ]
                        .filter(Boolean)
                        .join(' · ')
                    : t('groupUsers.noEmployment')
                }
                meta={
                  roles.length > 0 || company.status === 'archived' ? (
                    <>
                      {roles.map((role) => (
                        <StatusBadge key={role} status="info">
                          {tc(`roles.${role}`)}
                        </StatusBadge>
                      ))}
                      {company.status === 'archived' && (
                        <StatusBadge status="neutral">{tc('companyStatus.archived')}</StatusBadge>
                      )}
                    </>
                  ) : undefined
                }
              />
            ))}
          </List>
        )}
      </section>

      <section aria-labelledby={`user-sessions-${user.id}`} className="grid gap-3">
        <h2 id={`user-sessions-${user.id}`} className="text-base font-semibold">
          {t('groupUsers.sessions')}
        </h2>
        {user.sessions.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('groupUsers.noSessions')}</p>
        ) : (
          <List>
            {user.sessions.map((session) => (
              <ListItem
                key={session.id}
                leading={<DeviceIcon device={session.device} />}
                title={deviceLabel(t, session.device)}
                description={sessionDescription(t, session, language)}
                wrapDescription
                meta={
                  <span className="text-xs text-muted-foreground">
                    {signedInAt(t, session.createdAt, language)}
                  </span>
                }
              />
            ))}
          </List>
        )}
      </section>

      <ResetMfaSheet
        open={resettingMfa}
        onOpenChange={setResettingMfa}
        userId={user.id}
        name={name}
        onReset={refresh}
      />
      <ConfirmSheet
        open={pending !== undefined}
        onOpenChange={(open) => !open && setPending(undefined)}
        title={confirm ? confirm.title : ''}
        description={confirm?.description}
        confirmLabel={confirm?.label}
        destructive={pending !== 'enable'}
        onConfirm={() => pending && void run(pending)}
      />
    </div>
  )
}
