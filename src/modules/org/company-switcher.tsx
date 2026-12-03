import { Link, useNavigate, useRouterState } from '@tanstack/react-router'
import { Building2Icon, CheckIcon, ChevronsUpDownIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { MeCompany } from '@/api/generated/model'
import { Avatar } from '@/components/avatar'
import { CountBadge } from '@/components/count-badge'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { refetchOnImageError } from '@/lib/presigned-image'
import { cn } from '@/lib/utils'
import { useApprovalCountsByCompany } from '@/modules/approvals/use-approvals-summary'
import { useMeQuery } from '@/modules/iam/session'

/** A company's brand colour as a small dot: an identity cue only (design-principles.md). */
export function BrandDot({ color, className }: { color: string | null; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-block size-2.5 shrink-0 rounded-full ring-1 ring-foreground/15',
        !color && 'bg-muted-foreground/40',
        className,
      )}
      style={color ? { backgroundColor: color } : undefined}
    />
  )
}

/**
 * A company's small identity mark: its logo (PLT-02) when it has one, otherwise the brand-colour
 * dot. Logo URLs come with `/me` and expire, so a broken one refetches `/me`.
 */
export function CompanyMark({ company, className }: { company: MeCompany; className?: string }) {
  const me = useMeQuery()
  if (!company.logoUrl) return <BrandDot color={company.brandColor} className={className} />
  return (
    <Avatar
      name={company.displayName}
      initials={company.code.slice(0, 2)}
      src={company.logoUrl}
      ringColor={company.brandColor}
      size="xs"
      decorative
      onImageError={refetchOnImageError(me)}
    />
  )
}

/** The user's roles in a company, translated, for example "Admin Perusahaan · Admin HR". */
export function useRoleLabels() {
  const { t } = useTranslation()
  return (company: MeCompany) => company.roles.map((role) => t(`roles.${role}`)).join(' · ')
}

/** The same page in another company: the URL's first segment (the company code) changes. */
function pathInCompany(pathname: string, code: string): string {
  const rest = pathname.split('/').slice(2).join('/')
  return `/${code.toLowerCase()}${rest ? `/${rest}` : ''}`
}

interface CompanyOptionsProps {
  companies: readonly MeCompany[]
  activeId: string
  onPick: (company: MeCompany) => void
  /** Steps waiting for the user in each company (APR-02), shown for the other companies. */
  pending?: ReadonlyMap<string, number>
}

function CompanyOptions({ companies, activeId, onPick, pending }: CompanyOptionsProps) {
  const { t } = useTranslation('org')
  const { t: ta } = useTranslation('approvals')
  const roleLabels = useRoleLabels()
  return (
    <ul aria-label={t('switcher.list')} className="grid gap-1">
      {companies.map((company) => {
        const active = company.id === activeId
        const roles = roleLabels(company)
        const waiting = active ? 0 : (pending?.get(company.id) ?? 0)
        return (
          <li key={company.id}>
            <button
              type="button"
              aria-current={active ? 'true' : undefined}
              onClick={() => onPick(company)}
              className={cn(
                'flex min-h-14 w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors hover:bg-accent focus-visible:outline-offset-[-2px] lg:min-h-12',
                active && 'bg-primary/10',
              )}
            >
              <CompanyMark company={company} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{company.displayName}</span>
                <span className="block truncate text-sm text-muted-foreground">
                  {company.code}
                  {roles && ` · ${roles}`}
                </span>
                {waiting > 0 && (
                  <span className="sr-only">, {ta('switcher.pending', { count: waiting })}</span>
                )}
              </span>
              <CountBadge count={waiting} className="shrink-0" />
              {active && <CheckIcon className="size-5 shrink-0 text-primary" aria-hidden="true" />}
            </button>
          </li>
        )
      })}
    </ul>
  )
}

/** The way to "Perusahaan saya" (PPL-02) under the list: details and the default company. */
function MyCompaniesLink({ onNavigate }: { onNavigate: () => void }) {
  const { t } = useTranslation()
  return (
    <div className="mt-1 border-t pt-1">
      <Link
        to="/account/companies"
        onClick={onNavigate}
        className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-offset-[-2px] lg:min-h-10"
      >
        <Building2Icon className="size-4 shrink-0" aria-hidden="true" />
        {t('accountArea.items.companies')}
      </Link>
    </div>
  )
}

interface CompanySwitcherProps {
  company: MeCompany
  /** `topBar`: mobile top app bar (bottom sheet). `sidebar`: rail or sidebar header (popover). */
  variant: 'topBar' | 'sidebar'
  /** Sidebar only: the full sidebar rather than the rail. */
  expanded?: boolean
}

/**
 * The company switcher (ORG-03): shows the active company and lists the companies the user can
 * open, with a link to "Perusahaan saya" (PPL-02). Picking one opens the same page in that company, which changes the URL prefix and clears
 * the company's cached data (see active-company.ts).
 */
export function CompanySwitcher({ company, variant, expanded = false }: CompanySwitcherProps) {
  const { t } = useTranslation('org')
  const meQuery = useMeQuery()
  const me = meQuery.data
  const navigate = useNavigate()
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const [open, setOpen] = useState(false)
  const companies = me?.companies ?? [company]
  // Counts of the other companies, only for people in more than one (APR-02).
  const pending = useApprovalCountsByCompany(companies.length > 1)

  const pick = (next: MeCompany) => {
    setOpen(false)
    if (next.id !== company.id) void navigate({ href: pathInCompany(pathname, next.code) })
  }

  if (variant === 'topBar') {
    return (
      <ResponsiveDialog
        open={open}
        onOpenChange={setOpen}
        title={t('switcher.title')}
        trigger={
          <button
            type="button"
            className="-ml-2 flex h-11 min-w-0 items-center gap-2 rounded-md px-2 text-base font-semibold hover:bg-accent"
          >
            <CompanyMark company={company} />
            <span className="sr-only">{t('switcher.label')}: </span>
            <span className="truncate">
              {company.code}{' '}
              <span className="text-sm font-normal text-muted-foreground">
                {company.displayName}
              </span>
            </span>
            <ChevronsUpDownIcon
              className="size-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
          </button>
        }
      >
        <CompanyOptions
          companies={companies}
          activeId={company.id}
          onPick={pick}
          pending={pending}
        />
        <MyCompaniesLink onNavigate={() => setOpen(false)} />
      </ResponsiveDialog>
    )
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            'flex min-w-0 items-center gap-3 rounded-md hover:bg-accent',
            expanded ? 'h-11 w-full px-2 lg:h-10' : 'size-11 justify-center',
          )}
        >
          <Avatar
            name={company.displayName}
            initials={company.code.slice(0, 4)}
            src={company.logoUrl}
            ringColor={company.brandColor}
            size="sm"
            decorative
            onImageError={refetchOnImageError(meQuery)}
          />
          <span className={cn('min-w-0 flex-1 text-left', !expanded && 'sr-only')}>
            <span className="sr-only">{t('switcher.label')}: </span>
            <span className="block truncate text-sm font-semibold">{company.displayName}</span>
            <span className="block truncate text-xs text-muted-foreground">{company.code}</span>
          </span>
          {expanded && (
            <ChevronsUpDownIcon
              className="size-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent side={expanded ? 'bottom' : 'right'} align="start" className="w-72 p-2">
        <p className="px-3 pt-1 pb-2 text-xs font-medium text-muted-foreground">
          {t('switcher.title')}
        </p>
        <CompanyOptions
          companies={companies}
          activeId={company.id}
          onPick={pick}
          pending={pending}
        />
        <MyCompaniesLink onNavigate={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  )
}
