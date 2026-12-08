import { Link, useNavigate } from '@tanstack/react-router'
import { PlusIcon, SearchIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getListCompaniesQueryKey, listCompanies } from '@/api/generated/endpoints/group/group'
import type { CompanySummary } from '@/api/generated/model'
import { type CompanyStatus, CompanyStatus as CompanyStatuses } from '@/api/generated/model'
import { useCursorList } from '@/api/use-cursor-list'
import { Avatar } from '@/components/avatar'
import { EmptyState } from '@/components/empty-state'
import { FilterChips, FilterSheet } from '@/components/filter-sheet'
import { List, ListItem } from '@/components/list'
import { PageHeader } from '@/components/page-header'
import { NoAccessState, QueryStates } from '@/components/query-states'
import { SegmentedControl } from '@/components/segmented-control'
import { StatusBadge } from '@/components/status-badge'
import { StickyActionBar } from '@/components/sticky-action-bar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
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
import { mediaQueries } from '@/lib/media'
import { refetchOnImageError } from '@/lib/presigned-image'
import { useDebouncedValue } from '@/lib/use-debounced-value'
import { useMediaQuery } from '@/lib/use-media-query'
import { pageHelp } from '@/modules/help/content/page-help'
import { useCan } from '@/modules/iam/permissions'
import { CompanyFormDialog } from './company-form-dialog'

export interface CompaniesSearch {
  q?: string
  status?: CompanyStatus
}

interface CompaniesPageProps {
  search: CompaniesSearch
  onSearchChange: (search: CompaniesSearch) => void
}

const PAGE_SIZE = 20

/** A company's identity: its code as initials, with the brand colour as a ring. */
export function CompanyAvatar({
  company,
  size = 'md',
  onImageError,
}: {
  company: Pick<CompanySummary, 'code' | 'displayName' | 'brandColor' | 'logoUrl'>
  size?: 'xs' | 'sm' | 'md' | 'lg'
  /** The logo's presigned URL expired (PLT-02): refetch the data that carries it. */
  onImageError?: () => void
}) {
  return (
    <Avatar
      name={company.displayName}
      initials={company.code.slice(0, 4)}
      src={company.logoUrl}
      ringColor={company.brandColor}
      size={size}
      decorative
      onImageError={onImageError}
    />
  )
}

export function CompanyStatusBadge({ status }: { status: CompanyStatus }) {
  const { t } = useTranslation()
  return (
    <StatusBadge status={status === 'active' ? 'success' : 'neutral'}>
      {t(`companyStatus.${status}`)}
    </StatusBadge>
  )
}

/** Companies (ORG-02): search and status filter, cards on mobile, a table on desktop. */
export function CompaniesPage({ search, onSearchChange }: CompaniesPageProps) {
  const { t } = useTranslation('org')
  const { t: tc } = useTranslation()
  const can = useCan()
  const navigate = useNavigate()
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const searchId = useId()
  const statusId = useId()
  const [creating, setCreating] = useState(false)
  const [filterOpen, setFilterOpen] = useState(false)
  const [draftStatus, setDraftStatus] = useState<CompanyStatus | 'all'>(search.status ?? 'all')
  const [text, setText] = useState(search.q ?? '')
  const debouncedText = useDebouncedValue(text.trim())

  // The URL holds the filters, so a filtered list can be linked and survives a reload.
  useEffect(() => {
    if ((search.q ?? '') !== debouncedText) {
      onSearchChange({ ...search, q: debouncedText || undefined })
    }
  }, [debouncedText, search, onSearchChange])

  const params = { query: search.q, status: search.status, limit: PAGE_SIZE }
  const companies = useCursorList({
    queryKey: getListCompaniesQueryKey(params),
    fetchPage: (cursor, signal) => listCompanies({ ...params, cursor }, { signal }),
  })
  const items = companies.items ?? []
  const filtered = Boolean(search.q || search.status)

  if (!can('org.company.read')) {
    return (
      <>
        <PageHeader help={pageHelp.groupCompanies} title={t('companies.title')} />
        <NoAccessState />
      </>
    )
  }

  const addButton = can('org.company.create') && (
    <Button type="button" onClick={() => setCreating(true)}>
      <PlusIcon aria-hidden="true" />
      {t('companies.add')}
    </Button>
  )
  const setStatus = (status: CompanyStatus | 'all') =>
    onSearchChange({ ...search, status: status === 'all' ? undefined : status })

  return (
    <>
      <PageHeader
        help={pageHelp.groupCompanies}
        title={t('companies.title')}
        description={t('companies.description')}
        actions={isDesktop ? addButton : undefined}
      />

      <div className="mb-4 grid gap-3">
        <div className="flex items-end gap-2">
          <div className="grid min-w-0 flex-1 gap-2 lg:max-w-sm">
            <Label htmlFor={searchId} className="sr-only lg:not-sr-only">
              {t('companies.search')}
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
                placeholder={t('companies.searchPlaceholder')}
                value={text}
                onChange={(event) => setText(event.target.value)}
                className="pl-9 lg:pl-8"
              />
            </div>
          </div>
          {isDesktop ? (
            <div className="grid w-48 gap-2">
              <Label htmlFor={statusId}>{t('companies.status')}</Label>
              <NativeSelect
                id={statusId}
                value={search.status ?? 'all'}
                onChange={(event) => setStatus(event.target.value as CompanyStatus | 'all')}
              >
                <NativeSelectOption value="all">{tc('filters.all')}</NativeSelectOption>
                {Object.values(CompanyStatuses).map((status) => (
                  <NativeSelectOption key={status} value={status}>
                    {tc(`companyStatus.${status}`)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
          ) : (
            <FilterSheet
              open={filterOpen}
              onOpenChange={(open) => {
                if (open) setDraftStatus(search.status ?? 'all')
                setFilterOpen(open)
              }}
              activeCount={search.status ? 1 : 0}
              onApply={() => {
                setStatus(draftStatus)
                setFilterOpen(false)
              }}
              onReset={() => setDraftStatus('all')}
            >
              <SegmentedControl
                label={t('companies.status')}
                value={draftStatus}
                onValueChange={setDraftStatus}
                options={[
                  { value: 'all', label: tc('filters.all') },
                  ...Object.values(CompanyStatuses).map((status) => ({
                    value: status,
                    label: tc(`companyStatus.${status}`),
                  })),
                ]}
              />
            </FilterSheet>
          )}
        </div>
        {!isDesktop && (
          <FilterChips
            chips={
              search.status
                ? [
                    {
                      id: 'status',
                      label: t('companies.statusChip', {
                        status: tc(`companyStatus.${search.status}`),
                      }),
                      onRemove: () => setStatus('all'),
                    },
                  ]
                : []
            }
          />
        )}
      </div>

      <QueryStates
        query={companies}
        loading={
          <div className="grid gap-2" aria-busy="true">
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
          </div>
        }
      >
        {items.length === 0 ? (
          filtered ? (
            <EmptyState
              illustration="search"
              title={t('companies.noResults')}
              description={t('companies.noResultsDescription')}
            />
          ) : (
            <EmptyState
              illustration="empty"
              title={t('companies.empty')}
              description={t('companies.emptyDescription')}
              action={addButton}
            />
          )
        ) : (
          <div className="grid gap-4">
            {isDesktop ? (
              <CompanyTable items={items} onLogoError={refetchOnImageError(companies)} />
            ) : (
              <CompanyCards items={items} onLogoError={refetchOnImageError(companies)} />
            )}
            {companies.hasNextPage && (
              <Button
                type="button"
                variant="outline"
                className="justify-self-center"
                disabled={companies.isFetchingNextPage}
                onClick={() => void companies.fetchNextPage()}
              >
                {tc('actions.loadMore')}
              </Button>
            )}
          </div>
        )}
      </QueryStates>

      {!isDesktop && addButton && <StickyActionBar>{addButton}</StickyActionBar>}
      <CompanyFormDialog
        open={creating}
        onOpenChange={setCreating}
        onSaved={(company) =>
          void navigate({ to: '/group/companies/$companyId', params: { companyId: company.id } })
        }
      />
    </>
  )
}

interface CompanyRowsProps {
  items: CompanySummary[]
  /** A logo's presigned URL expired (PLT-02): refetch the list. */
  onLogoError: () => void
}

function CompanyCards({ items, onLogoError }: CompanyRowsProps) {
  const { t } = useTranslation('org')
  return (
    <List aria-label={t('companies.list')}>
      {items.map((company) => (
        <ListItem
          key={company.id}
          leading={<CompanyAvatar company={company} onImageError={onLogoError} />}
          title={company.displayName}
          description={company.code}
          trailing={<CompanyStatusBadge status={company.status} />}
          to="/group/companies/$companyId"
          params={{ companyId: company.id }}
        />
      ))}
    </List>
  )
}

function CompanyTable({ items, onLogoError }: CompanyRowsProps) {
  const { t } = useTranslation('org')
  const { t: tc } = useTranslation()
  const navigate = useNavigate()

  // Fixed column widths and truncation keep the table within the page at every width.
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <Table className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead className="w-36 px-4">{t('companies.columns.code')}</TableHead>
            <TableHead>
              {t('companies.columns.displayName')} · {t('companies.columns.legalName')}
            </TableHead>
            <TableHead className="w-28">{t('companies.columns.parent')}</TableHead>
            <TableHead className="w-28">{t('companies.columns.timezone')}</TableHead>
            <TableHead className="w-32 px-4">{t('companies.columns.status')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((company) => (
            <TableRow
              key={company.id}
              className="cursor-pointer"
              onClick={() =>
                void navigate({
                  to: '/group/companies/$companyId',
                  params: { companyId: company.id },
                })
              }
            >
              <TableCell className="px-4">
                <div className="flex min-w-0 items-center gap-3">
                  <CompanyAvatar company={company} size="sm" onImageError={onLogoError} />
                  <span className="truncate font-mono font-medium">{company.code}</span>
                </div>
              </TableCell>
              <TableCell>
                {/* The real link, for keyboard and screen-reader users; the row click is a shortcut. */}
                <Link
                  to="/group/companies/$companyId"
                  params={{ companyId: company.id }}
                  onClick={(event) => event.stopPropagation()}
                  className="block truncate font-medium hover:underline"
                >
                  {company.displayName}
                </Link>
                <span className="block truncate text-muted-foreground">{company.legalName}</span>
              </TableCell>
              <TableCell className="truncate text-muted-foreground">
                {company.parent
                  ? company.parent.status === 'archived'
                    ? t('companies.parentArchived', { name: company.parent.code })
                    : company.parent.code
                  : '—'}
              </TableCell>
              <TableCell className="truncate text-muted-foreground">
                <abbr title={company.defaultTimezone} className="no-underline">
                  {tc(`timezonesShort.${company.defaultTimezone}`)}
                </abbr>
              </TableCell>
              <TableCell className="px-4">
                <CompanyStatusBadge status={company.status} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
