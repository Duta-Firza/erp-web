import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  ChevronRightIcon,
  FilePlusIcon,
  LibraryIcon,
  PlusIcon,
  ScaleIcon,
  SettingsIcon,
  ShieldAlertIcon,
} from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  getListLeaveTypesQueryKey,
  getListLeaveTypeTemplatesQueryKey,
  useCreateLeaveType,
  useGetLeaveSettings,
  useListLeaveTypes,
  useListLeaveTypeTemplates,
  useRestoreLeaveType,
} from '@/api/generated/endpoints/leave/leave'
import { type LeaveType, ListLeaveTypesIncludeArchived } from '@/api/generated/model'
import { problemMessage } from '@/api/problem-message'
import { useActiveCompany } from '@/app/navigation'
import { EmptyState } from '@/components/empty-state'
import { List, ListItem } from '@/components/list'
import { PageHeader } from '@/components/page-header'
import { NoAccessState, QueryStates } from '@/components/query-states'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { StatusBadge } from '@/components/status-badge'
import { StickyActionBar } from '@/components/sticky-action-bar'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { mediaQueries } from '@/lib/media'
import { useMediaQuery } from '@/lib/use-media-query'
import { useCan } from '@/modules/iam/permissions'
import { formatDay } from '@/modules/people/dates'
import { groupByCategory, LeaveColorDot } from '../leave-parts'

/** The badges of a type: "Belum diverifikasi", "Tidak berbayar", "Diarsipkan". */
export function LeaveTypeBadges({ type }: { type: LeaveType }) {
  const { t } = useTranslation('leave')
  if (type.reviewed && type.paid && !type.archived) return null
  return (
    <>
      {!type.reviewed && !type.archived && (
        <StatusBadge status="warning" icon={ShieldAlertIcon}>
          {t('types.unreviewed')}
        </StatusBadge>
      )}
      {!type.paid && <StatusBadge status="neutral">{t('types.unpaid')}</StatusBadge>}
      {type.archived && <StatusBadge status="neutral">{t('types.archived')}</StatusBadge>}
    </>
  )
}

/** "Nilai bawaan perlu diverifikasi HR sebelum dipakai" with the count of active unreviewed types. */
export function ReviewBanner({ count }: { count: number }) {
  const { t } = useTranslation('leave')
  if (count === 0) return null
  return (
    <div className="flex items-start gap-2 rounded-lg bg-warning/12 px-3 py-2.5 text-sm font-medium text-warning">
      <ShieldAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <p>
        {t('types.reviewBanner')} {t('types.reviewBannerCount', { count })}
      </p>
    </div>
  )
}

/** "Dari template" (LEV-01): the statutory templates the company does not have yet. */
function TemplateSheet({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation('leave')
  const { t: tc } = useTranslation()
  const queryClient = useQueryClient()
  const templates = useListLeaveTypeTemplates({ query: { enabled: open } })
  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: getListLeaveTypesQueryKey() })
    await queryClient.invalidateQueries({ queryKey: getListLeaveTypeTemplatesQueryKey() })
  }
  const create = useCreateLeaveType({
    mutation: {
      onSuccess: async (type) => {
        toast.success(t('types.templateAdded', { name: type.name }))
        await refresh()
      },
      onError: (error) => toast.error(problemMessage(tc, error)),
    },
  })
  const restore = useRestoreLeaveType({
    mutation: {
      onSuccess: async (type) => {
        toast.success(t('types.restored', { name: type.name }))
        await refresh()
      },
      onError: (error) => toast.error(problemMessage(tc, error)),
    },
  })
  const items = templates.data ?? []
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('types.templatesTitle')}
      description={t('types.fromTemplateDescription')}
    >
      <QueryStates
        query={templates}
        loading={<Skeleton className="h-40 w-full" aria-busy="true" />}
      >
        {items.length === 0 ? (
          <EmptyState icon={LibraryIcon} title={t('types.templatesEmpty')} className="py-8" />
        ) : (
          <ul className="grid gap-2">
            {items.map((template) => (
              <li
                key={template.templateCode}
                className="flex flex-col gap-2 rounded-xl border p-3 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{template.name}</p>
                  <p className="text-sm text-muted-foreground">{template.summary}</p>
                </div>
                {template.archivedTypeId ? (
                  <Button
                    type="button"
                    variant="outline"
                    aria-label={t('types.restoreName', { name: template.name })}
                    disabled={restore.isPending}
                    onClick={() => restore.mutate({ id: template.archivedTypeId ?? '' })}
                  >
                    {t('types.restore')}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    aria-label={t('types.templateAdd', { name: template.name })}
                    disabled={create.isPending}
                    onClick={() => create.mutate({ data: { templateCode: template.templateCode } })}
                  >
                    <PlusIcon aria-hidden="true" />
                    {tc('actions.add')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </QueryStates>
    </ResponsiveDialog>
  )
}

/**
 * "Pengaturan cuti" (`/$company/settings/leave`, LEV-01, LEV-02): the review banner, the general
 * settings card, and the leave types grouped by category with their rule line and badges. Cards
 * on phones (two columns on tablets), a table on desktop; each type opens its page.
 */
export function LeaveTypesPage() {
  const { t, i18n } = useTranslation('leave')
  const language = i18n.resolvedLanguage ?? 'id'
  const company = useActiveCompany()
  const can = useCan()
  const navigate = useNavigate()
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const archivedId = useId()
  const [showArchived, setShowArchived] = useState(false)
  const [adding, setAdding] = useState(false)
  const [templatesOpen, setTemplatesOpen] = useState(false)
  const readable = Boolean(company && can('leave.type.read', company.id))
  const canManage = Boolean(company && can('leave.type.manage', company.id))
  const types = useListLeaveTypes(
    showArchived ? { includeArchived: ListLeaveTypesIncludeArchived.true } : undefined,
    { query: { enabled: readable } },
  )
  const settings = useGetLeaveSettings({ query: { enabled: readable } })
  const code = company?.code.toLowerCase() ?? ''

  if (!readable) {
    return (
      <>
        <PageHeader title={t('types.title')} />
        <NoAccessState />
      </>
    )
  }

  const items = types.data ?? []
  const unreviewed = items.filter((type) => !type.reviewed && !type.archived).length
  const groups = groupByCategory(items)
  const addButton = canManage && (
    <Button type="button" onClick={() => setAdding(true)}>
      <PlusIcon aria-hidden="true" />
      {t('types.add')}
    </Button>
  )

  return (
    <>
      <PageHeader
        title={t('types.title')}
        description={t('types.description')}
        actions={isDesktop && addButton}
      />
      <div className="grid min-w-0 gap-6">
        <ReviewBanner count={unreviewed} />
        <Link
          to="/$company/settings/leave/general"
          params={{ company: code }}
          className="flex items-center gap-3 rounded-xl border bg-card p-4 transition-colors hover:bg-accent focus-visible:outline-offset-[-2px]"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <SettingsIcon className="size-5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">{t('types.general')}</span>
            {settings.data && (
              <span className="block text-sm text-muted-foreground">
                {t('types.generalSummary', {
                  basis: t(`settings.basisOptions.${settings.data.leaveYearBasis}`),
                  date: formatDay(settings.data.leaveStartDate, language),
                })}
              </span>
            )}
          </span>
          <ChevronRightIcon className="size-5 text-muted-foreground" aria-hidden="true" />
        </Link>
        {company && can('leave.balance.read', company.id) && (
          <Link
            to="/$company/leave/manage/reconciliation"
            params={{ company: code }}
            className="-mt-3 flex items-center gap-3 rounded-xl border bg-card p-4 transition-colors hover:bg-accent focus-visible:outline-offset-[-2px]"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <ScaleIcon className="size-5" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">{t('reconciliation.card')}</span>
              <span className="block text-sm text-muted-foreground">
                {t('reconciliation.cardDescription')}
              </span>
            </span>
            <ChevronRightIcon className="size-5 text-muted-foreground" aria-hidden="true" />
          </Link>
        )}
        <div className="flex items-center justify-between gap-3">
          <Label htmlFor={archivedId}>{t('types.showArchived')}</Label>
          <div className="flex min-h-11 items-center lg:min-h-9">
            <Switch id={archivedId} checked={showArchived} onCheckedChange={setShowArchived} />
          </div>
        </div>
        <QueryStates
          query={types}
          loading={
            <div className="grid gap-3" aria-busy="true">
              <Skeleton className="h-24 w-full rounded-xl" />
              <Skeleton className="h-24 w-full rounded-xl" />
            </div>
          }
        >
          {items.length === 0 ? (
            <EmptyState
              illustration="empty"
              title={t('types.empty')}
              description={canManage ? t('types.emptyDescription') : undefined}
              action={isDesktop ? addButton || undefined : undefined}
            />
          ) : isDesktop ? (
            <div className="overflow-hidden rounded-xl border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="px-4">{t('types.columns.name')}</TableHead>
                    <TableHead>{t('types.columns.category')}</TableHead>
                    <TableHead>{t('types.columns.rule')}</TableHead>
                    <TableHead className="px-4">{t('types.columns.status')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {groups.flatMap((group) =>
                    group.items.map((type) => (
                      <TableRow key={type.id}>
                        <TableCell className="px-4 align-top whitespace-normal">
                          <Link
                            to="/$company/settings/leave/$leaveTypeId"
                            params={{ company: code, leaveTypeId: type.id }}
                            className="flex items-center gap-2 font-medium underline-offset-4 hover:underline"
                          >
                            <LeaveColorDot color={type.color} />
                            {type.name}
                          </Link>
                          <p className="pl-5 text-sm text-muted-foreground">{type.code}</p>
                        </TableCell>
                        <TableCell className="align-top">
                          {t(`categories.${type.category}`)}
                        </TableCell>
                        <TableCell className="align-top whitespace-normal text-muted-foreground">
                          {type.ruleLine}
                        </TableCell>
                        <TableCell className="px-4 align-top">
                          <div className="flex flex-wrap gap-1.5">
                            <LeaveTypeBadges type={type} />
                            {type.reviewed && !type.archived && (
                              <StatusBadge status="success">{t('types.reviewed')}</StatusBadge>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    )),
                  )}
                </TableBody>
              </Table>
            </div>
          ) : (
            <div className="grid gap-6">
              {groups.map((group) => (
                <section
                  key={group.category}
                  aria-labelledby={`category-${group.category}`}
                  className="grid gap-3"
                >
                  <h2 id={`category-${group.category}`} className="text-base font-semibold">
                    {t(`categories.${group.category}`)}
                  </h2>
                  <ul className="grid gap-3 md:grid-cols-2">
                    {group.items.map((type) => (
                      <li key={type.id}>
                        <Link
                          to="/$company/settings/leave/$leaveTypeId"
                          params={{ company: code, leaveTypeId: type.id }}
                          className="grid h-full gap-2 rounded-xl border bg-card p-4 transition-colors hover:bg-accent focus-visible:outline-offset-[-2px]"
                        >
                          <span className="flex items-center gap-2">
                            <LeaveColorDot color={type.color} />
                            <span className="min-w-0 flex-1 font-medium">{type.name}</span>
                            <span className="text-sm text-muted-foreground">{type.code}</span>
                          </span>
                          <span className="text-sm text-muted-foreground">{type.ruleLine}</span>
                          <span className="flex flex-wrap gap-1.5 empty:hidden">
                            <LeaveTypeBadges type={type} />
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </QueryStates>
      </div>
      {!isDesktop && addButton && <StickyActionBar>{addButton}</StickyActionBar>}
      <ResponsiveDialog open={adding} onOpenChange={setAdding} title={t('types.addTitle')}>
        <List>
          <ListItem
            leading={<LibraryIcon />}
            title={t('types.fromTemplate')}
            description={t('types.fromTemplateDescription')}
            wrapDescription
            onClick={() => {
              setAdding(false)
              setTemplatesOpen(true)
            }}
          />
          <ListItem
            leading={<FilePlusIcon />}
            title={t('types.custom')}
            description={t('types.customDescription')}
            wrapDescription
            onClick={() => {
              setAdding(false)
              void navigate({ to: '/$company/settings/leave/new', params: { company: code } })
            }}
          />
        </List>
      </ResponsiveDialog>
      <TemplateSheet open={templatesOpen} onOpenChange={setTemplatesOpen} />
    </>
  )
}
