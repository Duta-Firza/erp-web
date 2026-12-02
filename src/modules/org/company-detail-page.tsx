import { useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  ArrowLeftIcon,
  EllipsisIcon,
  PencilIcon,
  SearchXIcon,
} from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  getGetGroupCompanyQueryKey,
  getListCompaniesQueryKey,
  useGetGroupCompany,
  useUnarchiveCompany,
} from '@/api/generated/endpoints/group/group'
import { getGetMeQueryKey } from '@/api/generated/endpoints/me/me'
import type { Company } from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { ConfirmSheet } from '@/components/confirm-sheet'
import { EmptyState } from '@/components/empty-state'
import { PageHeader } from '@/components/page-header'
import { NoAccessState, QueryStates } from '@/components/query-states'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useFormat } from '@/lib/format'
import { mediaQueries } from '@/lib/media'
import { formatTaxId } from '@/lib/npwp'
import { refetchOnImageError } from '@/lib/presigned-image'
import { useMediaQuery } from '@/lib/use-media-query'
import { useCan } from '@/modules/iam/permissions'
import { ArchiveCompanyDialog } from './archive-company-dialog'
import { CompanyAvatar, CompanyStatusBadge } from './companies-page'
import { CompanyAdmins } from './company-admins'
import { CompanyFormDialog } from './company-form-dialog'

export type CompanyTab = 'profile' | 'admins'

interface CompanyDetailPageProps {
  companyId: string
  tab: CompanyTab
  onTabChange: (tab: CompanyTab) => void
}

function BackToList() {
  const { t } = useTranslation('org')
  return (
    <Button variant="ghost" className="-ml-3 mb-2 text-muted-foreground" asChild>
      <Link to="/group/companies">
        <ArrowLeftIcon aria-hidden="true" />
        {t('companies.backToList')}
      </Link>
    </Button>
  )
}

/** Company detail (ORG-02): the profile and the Company Admins, with edit and archive. */
export function CompanyDetailPage({ companyId, tab, onTabChange }: CompanyDetailPageProps) {
  const { t } = useTranslation('org')
  const can = useCan()
  const company = useGetGroupCompany(companyId)

  if (!can('org.company.read')) {
    return (
      <>
        <BackToList />
        <PageHeader title={t('companies.title')} />
        <NoAccessState />
      </>
    )
  }
  if (company.data) {
    return (
      <CompanyDetail
        company={company.data}
        tab={tab}
        onTabChange={onTabChange}
        onLogoError={refetchOnImageError(company)}
      />
    )
  }

  const notFound = isApiProblem(company.error) && company.error.status === 404
  return (
    <>
      <BackToList />
      {notFound ? (
        <>
          <PageHeader title={t('companies.detail.notFound')} />
          <EmptyState
            icon={SearchXIcon}
            title={t('companies.detail.notFound')}
            description={t('companies.detail.notFoundDescription')}
          />
        </>
      ) : (
        <>
          <PageHeader title={t('companies.title')} />
          <QueryStates
            query={company}
            loading={
              <div className="grid gap-4" aria-busy="true">
                <Skeleton className="h-10 w-64" />
                <Skeleton className="h-64 w-full rounded-xl" />
              </div>
            }
          >
            {null}
          </QueryStates>
        </>
      )}
    </>
  )
}

function CompanyDetail({
  company,
  tab,
  onTabChange,
  onLogoError,
}: {
  company: Company
  tab: CompanyTab
  onTabChange: (tab: CompanyTab) => void
  onLogoError: () => void
}) {
  const { t } = useTranslation('org')
  const { t: tc } = useTranslation()
  const can = useCan()
  const queryClient = useQueryClient()
  const isTabletUp = useMediaQuery(mediaQueries.md)
  const [editing, setEditing] = useState(false)
  const [archiving, setArchiving] = useState(false)
  const [unarchiving, setUnarchiving] = useState(false)
  const unarchive = useUnarchiveCompany()
  const archived = company.status === 'archived'
  const canEdit = can('org.company.update')
  const canArchive = can('org.company.archive')
  const canSeeAdmins = can('iam.role_assignment.manage')
  const activeTab = canSeeAdmins ? tab : 'profile'

  const onUnarchive = async () => {
    try {
      const updated = await unarchive.mutateAsync({ id: company.id })
      queryClient.setQueryData(getGetGroupCompanyQueryKey(company.id), updated)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getListCompaniesQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() }),
      ])
      toast.success(t('companies.unarchive.done', { name: company.displayName }))
    } catch (error) {
      toast.error(problemMessage(tc, error))
    }
  }

  const actions = (
    <>
      {canEdit && (
        <Button type="button" variant="outline" onClick={() => setEditing(true)}>
          <PencilIcon aria-hidden="true" />
          {tc('actions.edit')}
        </Button>
      )}
      {canArchive &&
        (archived ? (
          <Button type="button" variant="outline" onClick={() => setUnarchiving(true)}>
            <ArchiveRestoreIcon aria-hidden="true" />
            {t('companies.unarchive.action')}
          </Button>
        ) : (
          <Button type="button" variant="outline" onClick={() => setArchiving(true)}>
            <ArchiveIcon aria-hidden="true" />
            {t('companies.archive.action')}
          </Button>
        ))}
    </>
  )
  const hasActions = canEdit || canArchive
  // Mobile: the actions live in the "⋯" menu (docs/03-design/responsive-layout.md).
  const overflowMenu = hasActions && (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="icon">
          <EllipsisIcon />
          <span className="sr-only">{tc('actions.moreActions')}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {canEdit && (
          <DropdownMenuItem onSelect={() => setEditing(true)}>
            <PencilIcon aria-hidden="true" />
            {tc('actions.edit')}
          </DropdownMenuItem>
        )}
        {canArchive &&
          (archived ? (
            <DropdownMenuItem onSelect={() => setUnarchiving(true)}>
              <ArchiveRestoreIcon aria-hidden="true" />
              {t('companies.unarchive.action')}
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem variant="destructive" onSelect={() => setArchiving(true)}>
              <ArchiveIcon aria-hidden="true" />
              {t('companies.archive.action')}
            </DropdownMenuItem>
          ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )

  return (
    <>
      <BackToList />
      <div className="mb-6 flex items-start gap-4 md:mb-8">
        <CompanyAvatar company={company} size="lg" onImageError={onLogoError} />
        <PageHeader
          title={company.displayName}
          description={`${company.code} · ${company.legalName}`}
          actions={isTabletUp ? actions : undefined}
          className="mb-0 min-w-0 flex-1 md:mb-0"
        />
        {!isTabletUp && overflowMenu && <div className="shrink-0">{overflowMenu}</div>}
      </div>

      {archived && (
        <p className="mb-6 flex items-start gap-2 rounded-lg bg-muted px-3 py-2.5 text-sm text-muted-foreground">
          <ArchiveIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t('companies.detail.archivedNotice')}
        </p>
      )}

      {canSeeAdmins ? (
        <Tabs value={activeTab} onValueChange={(value) => onTabChange(value as CompanyTab)}>
          <TabsList aria-label={t('companies.detail.tabs')} className="w-full md:w-fit">
            <TabsTrigger value="profile" className="md:px-4">
              {t('companies.detail.profile')}
            </TabsTrigger>
            <TabsTrigger value="admins" className="md:px-4">
              {t('companies.detail.admins')}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="profile" className="pt-4">
            <CompanyProfile company={company} />
          </TabsContent>
          <TabsContent value="admins" className="pt-4">
            <CompanyAdmins company={company} />
          </TabsContent>
        </Tabs>
      ) : (
        <CompanyProfile company={company} />
      )}

      <CompanyFormDialog
        open={editing}
        onOpenChange={setEditing}
        company={company}
        onLogoError={onLogoError}
      />
      <ArchiveCompanyDialog company={company} open={archiving} onOpenChange={setArchiving} />
      <ConfirmSheet
        open={unarchiving}
        onOpenChange={setUnarchiving}
        title={t('companies.unarchive.title', { name: company.displayName })}
        description={t('companies.unarchive.description')}
        confirmLabel={t('companies.unarchive.action')}
        onConfirm={() => void onUnarchive()}
      />
    </>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid min-w-0 gap-1 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-4">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm break-words">{children}</dd>
    </div>
  )
}

/** The company's profile, read-only. Shared with "My company" (ORG-03). */
export function CompanyProfile({
  company,
  linkRelated = true,
}: {
  company: Company
  /** Link the parent and child companies to their group pages (group admins only). */
  linkRelated?: boolean
}) {
  const { t } = useTranslation('org')
  const { t: tc } = useTranslation()
  const format = useFormat()
  const none = t('companies.detail.none')

  return (
    <Card>
      <CardContent>
        <dl className="grid gap-4">
          <Field label={t('companies.form.code')}>
            <span className="font-mono">{company.code}</span>
          </Field>
          <Field label={t('companies.form.legalName')}>{company.legalName}</Field>
          <Field label={t('companies.form.displayName')}>{company.displayName}</Field>
          <Field label={t('companies.columns.status')}>
            <CompanyStatusBadge status={company.status} />
          </Field>
          <Field label={t('companies.form.parent')}>
            {company.parent && !linkRelated ? (
              company.parent.status === 'archived' ? (
                t('companies.parentArchived', {
                  name: `${company.parent.code} · ${company.parent.displayName}`,
                })
              ) : (
                `${company.parent.code} · ${company.parent.displayName}`
              )
            ) : company.parent ? (
              <Link
                to="/group/companies/$companyId"
                params={{ companyId: company.parent.id }}
                className="text-primary underline-offset-4 hover:underline"
              >
                {company.parent.status === 'archived'
                  ? t('companies.parentArchived', {
                      name: `${company.parent.code} · ${company.parent.displayName}`,
                    })
                  : `${company.parent.code} · ${company.parent.displayName}`}
              </Link>
            ) : (
              none
            )}
          </Field>
          <Field label={t('companies.detail.children')}>
            {company.children.length > 0 ? (
              <ul className="grid gap-1">
                {company.children.map((child) => (
                  <li key={child.id}>
                    {!linkRelated ? (
                      `${child.code} · ${child.displayName}`
                    ) : (
                      <Link
                        to="/group/companies/$companyId"
                        params={{ companyId: child.id }}
                        className="text-primary underline-offset-4 hover:underline"
                      >
                        {child.code} · {child.displayName}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              none
            )}
          </Field>
          <Field label={t('companies.form.timezone')}>
            {tc(`timezones.${company.defaultTimezone}`)}
          </Field>
          <Field label={t('companies.form.brandColor')}>
            {company.brandColor ? (
              <span className="inline-flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="size-4 rounded-full ring-1 ring-foreground/10"
                  style={{ backgroundColor: company.brandColor }}
                />
                <span className="font-mono">{company.brandColor}</span>
              </span>
            ) : (
              none
            )}
          </Field>
          <Field label={t('companies.form.taxId')}>
            {company.taxId ? (
              <span className="tabular-nums">{formatTaxId(company.taxId)}</span>
            ) : (
              none
            )}
          </Field>
          <Field label={t('companies.form.address')}>
            {company.address ? (
              <span className="whitespace-pre-line">{company.address}</span>
            ) : (
              none
            )}
          </Field>
          <Field label={t('companies.detail.createdAt')}>
            {format.dateTime(company.createdAt)}
          </Field>
          <Field label={t('companies.detail.updatedAt')}>
            {format.dateTime(company.updatedAt)}
          </Field>
          {company.archivedAt && (
            <Field label={t('companies.detail.archivedAt')}>
              {format.dateTime(company.archivedAt)}
            </Field>
          )}
        </dl>
      </CardContent>
    </Card>
  )
}
