import { useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  Building2Icon,
  ChevronDownIcon,
  EllipsisVerticalIcon,
  StarIcon,
  StarOffIcon,
} from 'lucide-react'
import { type ReactNode, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  getGetMeQueryKey,
  getListMyCompaniesQueryKey,
  useListMyCompanies,
  useSetMyDefaultCompany,
} from '@/api/generated/endpoints/me/me'
import type { MyCompany, MyEmploymentSummary } from '@/api/generated/model'
import { problemMessage } from '@/api/problem-message'
import { EmptyState } from '@/components/empty-state'
import { List, ListItem } from '@/components/list'
import { PageHeader } from '@/components/page-header'
import { QueryStates } from '@/components/query-states'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { refetchOnImageError } from '@/lib/presigned-image'
import { cn } from '@/lib/utils'
import { useMe } from '@/modules/iam/session'
import { CompanyAvatar } from '@/modules/org/companies-page'
import { formatDay } from '../dates'
import { EmploymentStatusBadge } from '../employment-status-badge'
import { AccountBackLink } from './account-layout'

/**
 * "Perusahaan saya" (PPL-02): every company the user can open, with their employment summary there
 * (or their roles), the default company ("Utama", opened first on a new device), and the ended
 * employments in a collapsed "Riwayat". Nothing about companies the user cannot open.
 */
export function MyCompaniesPage() {
  const { t } = useTranslation('people')
  const companies = useListMyCompanies()
  const items = companies.data?.data ?? []
  const history = items.flatMap((item) =>
    item.endedEmployments.map((employment) => ({ item, employment })),
  )

  return (
    <>
      <AccountBackLink />
      <PageHeader title={t('myCompanies.title')} description={t('myCompanies.description')} />
      <QueryStates
        query={companies}
        loading={
          <div className="grid gap-4 md:grid-cols-2" aria-busy="true">
            <Skeleton className="h-56 w-full rounded-xl" />
            <Skeleton className="h-56 w-full rounded-xl" />
          </div>
        }
      >
        {items.length === 0 ? (
          <EmptyState
            icon={Building2Icon}
            title={t('myCompanies.empty')}
            description={t('myCompanies.emptyDescription')}
          />
        ) : (
          <div className="grid gap-8">
            <ul aria-label={t('myCompanies.list')} className="grid gap-4 md:grid-cols-2">
              {items.map((item) => (
                <li key={item.company.id} className="min-w-0">
                  <CompanyCard item={item} onImageError={refetchOnImageError(companies)} />
                </li>
              ))}
            </ul>
            {history.length > 0 && <History entries={history} />}
          </div>
        )}
      </QueryStates>
    </>
  )
}

function CompanyCard({ item, onImageError }: { item: MyCompany; onImageError: () => void }) {
  const { t } = useTranslation('people')
  const { t: tc } = useTranslation()
  const me = useMe()
  const queryClient = useQueryClient()
  const setDefault = useSetMyDefaultCompany()
  const { company, employment, isDefault } = item
  const roles = item.roles.filter((role) => role !== 'employee')

  const choose = async (companyId: string | null) => {
    try {
      await setDefault.mutateAsync({ data: { companyId } })
      toast.success(
        companyId
          ? t('myCompanies.defaultSet', { company: company.displayName })
          : t('myCompanies.defaultCleared', { company: company.displayName }),
      )
    } catch (error) {
      toast.error(problemMessage(tc, error))
    } finally {
      // `/me` carries the default too; a company that cannot be opened any more drops out.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getListMyCompaniesQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() }),
      ])
    }
  }

  return (
    <Card className="h-full">
      <CardContent className="flex h-full flex-col gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <CompanyAvatar company={company} onImageError={onImageError} />
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-semibold">{company.displayName}</h2>
            <p className="truncate text-sm text-muted-foreground">{company.code}</p>
          </div>
          {isDefault && (
            <StatusBadge status="info" icon={StarIcon}>
              {t('myCompanies.default')}
            </StatusBadge>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="-mt-1.5 -mr-2 shrink-0"
                disabled={setDefault.isPending}
              >
                <EllipsisVerticalIcon aria-hidden="true" />
                <span className="sr-only">
                  {t('myCompanies.actions', { company: company.displayName })}
                </span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              {isDefault ? (
                <DropdownMenuItem onSelect={() => void choose(null)}>
                  <StarOffIcon aria-hidden="true" />
                  {t('myCompanies.clearDefault')}
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem onSelect={() => void choose(company.id)}>
                  <StarIcon aria-hidden="true" />
                  {t('myCompanies.makeDefault')}
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {employment ? (
          <EmploymentSummary employment={employment} />
        ) : roles.length > 0 ? (
          <p className="text-sm">
            <span className="text-muted-foreground">{t('myCompanies.roles')}: </span>
            {roles.map((role) => tc(`roles.${role}`)).join(' · ')}
          </p>
        ) : (
          me &&
          me.groupRoles.length > 0 && (
            <p className="text-sm text-muted-foreground">{t('myCompanies.groupAccess')}</p>
          )
        )}

        <Button variant="outline" className="mt-auto w-full md:w-fit" asChild>
          <Link to="/$company" params={{ company: company.code.toLowerCase() }}>
            {t('myCompanies.open')}
            <span className="sr-only"> {company.displayName}</span>
          </Link>
        </Button>
      </CardContent>
    </Card>
  )
}

function EmploymentSummary({ employment }: { employment: MyEmploymentSummary }) {
  const { t, i18n } = useTranslation('people')
  const language = i18n.resolvedLanguage ?? 'id'
  const rows: [string, ReactNode][] = [
    [
      t('myCompanies.employeeNo'),
      <span key="no" className="tabular-nums">
        {employment.employeeNo}
      </span>,
    ],
    [t('myCompanies.position'), employment.primaryPosition?.title ?? '—'],
    [t('myCompanies.department'), employment.department?.name ?? '—'],
    [t('myCompanies.joinDate'), formatDay(employment.joinDate, language)],
  ]
  return (
    <dl className="grid gap-2 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="flex min-w-0 justify-between gap-4">
          <dt className="shrink-0 text-muted-foreground">{label}</dt>
          <dd className="min-w-0 text-right break-words">{value}</dd>
        </div>
      ))}
      <div className="flex min-w-0 items-center justify-between gap-4">
        <dt className="shrink-0 text-muted-foreground">{t('myCompanies.status')}</dt>
        <dd>
          <EmploymentStatusBadge employee={employment} />
        </dd>
      </div>
    </dl>
  )
}

interface HistoryEntry {
  item: MyCompany
  employment: MyEmploymentSummary
}

/** Ended employments, collapsed by default. They never make a company openable again. */
function History({ entries }: { entries: HistoryEntry[] }) {
  const { t, i18n } = useTranslation('people')
  const language = i18n.resolvedLanguage ?? 'id'
  const [open, setOpen] = useState(false)
  const contentId = useId()
  return (
    <section className="grid gap-3">
      <h2>
        <Button
          type="button"
          variant="ghost"
          className="-ml-3 text-base font-semibold"
          aria-expanded={open}
          aria-controls={contentId}
          onClick={() => setOpen((value) => !value)}
        >
          <ChevronDownIcon
            aria-hidden="true"
            className={cn(
              'transition-transform motion-reduce:transition-none',
              !open && '-rotate-90',
            )}
          />
          {t('myCompanies.history', { count: entries.length })}
        </Button>
      </h2>
      <div id={contentId} hidden={!open}>
        <List>
          {entries.map(({ item, employment }) => (
            <ListItem
              key={employment.id}
              leading={<CompanyAvatar company={item.company} size="sm" />}
              title={item.company.displayName}
              description={[employment.employeeNo, employment.primaryPosition?.title]
                .filter(Boolean)
                .join(' · ')}
              meta={
                <StatusBadge status="neutral">
                  {employment.endDate
                    ? t('myCompanies.endedOn', { date: formatDay(employment.endDate, language) })
                    : t('status.ended')}
                </StatusBadge>
              }
            />
          ))}
        </List>
      </div>
    </section>
  )
}
