import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  Building2Icon,
  CalendarHeartIcon,
  EllipsisVerticalIcon,
  FlagIcon,
  PencilIcon,
} from 'lucide-react'
import { type ReactNode, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { HolidayType } from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { FilterChips, FilterSheet } from '@/components/filter-sheet'
import { List } from '@/components/list'
import { SegmentedControl } from '@/components/segmented-control'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { YearSwitcher } from '@/components/year-switcher'
import { formatMonth, groupByMonth } from '../dates'

/** Holidays shown per year; `status=all` also lists archived ones (to restore them). */
export interface HolidaysSearch {
  year?: number
  status?: 'all'
}

/** The year and status of a holidays page from its raw search params. */
export function validateHolidaysSearch(search: Record<string, unknown>): HolidaysSearch {
  const year = Number(search.year)
  return {
    ...(Number.isInteger(year) && year >= 2000 && year <= 2100 && { year }),
    ...(search.status === 'all' && { status: 'all' as const }),
  }
}

const typeIcons = {
  national: FlagIcon,
  collective_leave: CalendarHeartIcon,
  company: Building2Icon,
} as const

/** "Nasional", "Cuti bersama" or "Perusahaan", with an icon. */
export function HolidayTypeBadge({ type }: { type: HolidayType }) {
  const { t } = useTranslation('attendance')
  return (
    <StatusBadge status={type === 'company' ? 'neutral' : 'info'} icon={typeIcons[type]}>
      {t(`holidays.types.${type}`)}
    </StatusBadge>
  )
}

export function HolidayArchivedBadge() {
  const { t } = useTranslation('attendance')
  return (
    <StatusBadge status="neutral" icon={ArchiveIcon}>
      {t('holidays.archivedBadge')}
    </StatusBadge>
  )
}

interface HolidayToolbarProps {
  /** The year shown, once known (from the URL, else from the API's answer). */
  year: number | undefined
  search: HolidaysSearch
  onSearchChange: (search: HolidaysSearch) => void
  /** Whether the archived filter is offered (to people who can restore). */
  showStatus: boolean
  isDesktop: boolean
}

/**
 * The year switcher and, for managers, the archived filter: inline on desktop, in a filter sheet
 * with chips below 1024 px (as on the other administration lists).
 */
export function HolidayToolbar({
  year,
  search,
  onSearchChange,
  showStatus,
  isDesktop,
}: HolidayToolbarProps) {
  const { t } = useTranslation('attendance')
  const statusId = useId()
  const [filterOpen, setFilterOpen] = useState(false)
  const [draft, setDraft] = useState<'active' | 'all'>(search.status ?? 'active')
  const setStatus = (status: 'active' | 'all') =>
    onSearchChange({ ...search, status: status === 'all' ? 'all' : undefined })
  const options = [
    { value: 'active' as const, label: t('holidays.statusActive') },
    { value: 'all' as const, label: t('holidays.statusAll') },
  ]

  return (
    <div className="mb-4 grid gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <YearSwitcher
          label={t('holidays.year')}
          year={year}
          onYearChange={(next) => onSearchChange({ ...search, year: next })}
        />
        {showStatus &&
          (isDesktop ? (
            <div className="grid w-64 gap-2">
              <Label htmlFor={statusId}>{t('holidays.status')}</Label>
              <NativeSelect
                id={statusId}
                value={search.status ?? 'active'}
                onChange={(event) => setStatus(event.target.value as 'active' | 'all')}
              >
                {options.map((option) => (
                  <NativeSelectOption key={option.value} value={option.value}>
                    {option.label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
          ) : (
            <FilterSheet
              open={filterOpen}
              onOpenChange={(next) => {
                if (next) setDraft(search.status ?? 'active')
                setFilterOpen(next)
              }}
              activeCount={search.status ? 1 : 0}
              onApply={() => {
                setStatus(draft)
                setFilterOpen(false)
              }}
              onReset={() => setDraft('active')}
            >
              <SegmentedControl
                label={t('holidays.status')}
                value={draft}
                onValueChange={setDraft}
                options={options}
              />
            </FilterSheet>
          ))}
      </div>
      {showStatus && !isDesktop && (
        <FilterChips
          chips={
            search.status
              ? [
                  {
                    id: 'status',
                    label: t('holidays.statusAll'),
                    onRemove: () => setStatus('active'),
                  },
                ]
              : []
          }
        />
      )}
    </div>
  )
}

interface MonthListsProps<T extends { id: string; date: string }> {
  items: readonly T[]
  renderRow: (item: T) => ReactNode
}

/**
 * Holidays below 1024 px: one titled list per month (ATT-01), so a phone shows the year as a
 * short calendar without any table.
 */
export function HolidayMonthLists<T extends { id: string; date: string }>({
  items,
  renderRow,
}: MonthListsProps<T>) {
  const { i18n } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'id'
  const baseId = useId()
  return (
    <div className="grid gap-6">
      {groupByMonth(items).map((group) => {
        const headingId = `${baseId}-${group.month}`
        return (
          <section key={group.month} aria-labelledby={headingId} className="grid gap-2">
            <h2 id={headingId} className="text-base font-semibold">
              {formatMonth(group.month, language)}
            </h2>
            <List>{group.items.map(renderRow)}</List>
          </section>
        )
      })}
    </div>
  )
}

interface HolidayRowProps {
  /** The date chip. */
  leading: ReactNode
  title: string
  /** The full date in words. */
  date: string
  badges: ReactNode
  /** Extra text, for example why the company works that day. */
  note?: string
  /** A switch or an actions menu. */
  trailing?: ReactNode
}

/** One holiday in a month list: date chip, name, the date in words, badges, and its control. */
export function HolidayRow({ leading, title, date, badges, note, trailing }: HolidayRowProps) {
  return (
    <li className="flex min-h-14 items-center gap-3 px-4 py-3">
      {leading}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-pretty">{title}</p>
        <p className="text-sm text-muted-foreground">{date}</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">{badges}</div>
        {note && <p className="mt-1.5 text-sm text-pretty text-muted-foreground">{note}</p>}
      </div>
      {trailing && <div className="flex shrink-0 items-center">{trailing}</div>}
    </li>
  )
}

interface HolidayActionsProps {
  name: string
  archived: boolean
  disabled?: boolean
  onEdit: () => void
  onArchive: () => void
  onRestore: () => void
}

/** "Ubah" and "Arsipkan" (or "Pulihkan") for one holiday, behind a 44 px overflow button. */
export function HolidayActions({
  name,
  archived,
  disabled,
  onEdit,
  onArchive,
  onRestore,
}: HolidayActionsProps) {
  const { t } = useTranslation('attendance')
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon" disabled={disabled}>
          <EllipsisVerticalIcon aria-hidden="true" />
          <span className="sr-only">{t('holidays.actions', { name })}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {archived ? (
          <DropdownMenuItem onSelect={onRestore}>
            <ArchiveRestoreIcon aria-hidden="true" />
            {t('holidays.restore')}
          </DropdownMenuItem>
        ) : (
          <>
            <DropdownMenuItem onSelect={onEdit}>
              <PencilIcon aria-hidden="true" />
              {t('holidays.edit')}
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onSelect={onArchive}>
              <ArchiveIcon aria-hidden="true" />
              {t('holidays.archive')}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** The clashing dates of a `HOLIDAY_DUPLICATE` (`meta.dates`), or none. */
export function duplicateDates(error: unknown): string[] {
  if (!isApiProblem(error) || typeof error.body !== 'object' || error.body === null) return []
  const meta: unknown = Reflect.get(error.body, 'meta')
  if (typeof meta !== 'object' || meta === null) return []
  const dates: unknown = Reflect.get(meta, 'dates')
  return Array.isArray(dates)
    ? dates.filter((date): date is string => typeof date === 'string')
    : []
}
