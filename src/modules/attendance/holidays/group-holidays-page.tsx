import { useQueryClient } from '@tanstack/react-query'
import { PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  getListGroupHolidaysQueryKey,
  useArchiveGroupHoliday,
  useListGroupHolidays,
  useRestoreGroupHoliday,
} from '@/api/generated/endpoints/group/group'
import type { Holiday } from '@/api/generated/model'
import { problemMessage } from '@/api/problem-message'
import { ConfirmSheet } from '@/components/confirm-sheet'
import { DateChip } from '@/components/date-chip'
import { EmptyState } from '@/components/empty-state'
import { PageHeader } from '@/components/page-header'
import { NoAccessState, QueryStates } from '@/components/query-states'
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
import { mediaQueries } from '@/lib/media'
import { useMediaQuery } from '@/lib/use-media-query'
import { pageHelp } from '@/modules/help/content/page-help'
import { useCan } from '@/modules/iam/permissions'
import { formatLongDay } from '../dates'
import { type EditableHoliday, HolidayFormDialog } from './holiday-form-dialog'
import {
  HolidayActions,
  HolidayArchivedBadge,
  HolidayMonthLists,
  HolidayRow,
  HolidayToolbar,
  HolidayTypeBadge,
} from './holiday-parts'
import type { HolidaysSearch } from './holiday-search'

interface GroupHolidaysPageProps {
  search: HolidaysSearch
  onSearchChange: (search: HolidaysSearch) => void
}

/**
 * "Hari libur nasional" (ATT-01): the group calendar of national holidays and collective leave,
 * kept by the Group Super Admin from the official decree and shown in every company's calendar.
 */
export function GroupHolidaysPage(props: GroupHolidaysPageProps) {
  const { t } = useTranslation('attendance')
  const can = useCan()
  if (!can('attendance.national_holiday.manage')) {
    return (
      <>
        <PageHeader help={pageHelp.groupHolidays} title={t('holidays.groupTitle')} />
        <NoAccessState />
      </>
    )
  }
  return <GroupHolidays {...props} />
}

type Pending =
  | { kind: 'create' }
  | { kind: 'edit'; holiday: EditableHoliday }
  | { kind: 'archive'; holiday: Holiday }

function GroupHolidays({ search, onSearchChange }: GroupHolidaysPageProps) {
  const { t, i18n } = useTranslation('attendance')
  const { t: tc } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'id'
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const queryClient = useQueryClient()
  const [pending, setPending] = useState<Pending>()
  const holidays = useListGroupHolidays({
    year: search.year,
    includeArchived: search.status === 'all' ? 'true' : undefined,
  })
  const archive = useArchiveGroupHoliday()
  const restore = useRestoreGroupHoliday()
  const items = holidays.data?.data ?? []
  const year = search.year ?? holidays.data?.year
  const busy = archive.isPending || restore.isPending

  const run = async (action: () => Promise<unknown>, success: string) => {
    try {
      await action()
      toast.success(success)
      await queryClient.invalidateQueries({ queryKey: getListGroupHolidaysQueryKey() })
    } catch (error) {
      toast.error(problemMessage(tc, error))
    }
  }
  const actionsOf = (holiday: Holiday) => (
    <HolidayActions
      name={holiday.name}
      archived={holiday.archivedAt !== null}
      disabled={busy}
      onEdit={() =>
        setPending({
          kind: 'edit',
          holiday: { id: holiday.id, name: holiday.name, date: holiday.date, type: holiday.type },
        })
      }
      onArchive={() => setPending({ kind: 'archive', holiday })}
      onRestore={() =>
        void run(
          () => restore.mutateAsync({ id: holiday.id }),
          t('holidays.restored', { name: holiday.name }),
        )
      }
    />
  )
  const addButton = (
    <Button type="button" onClick={() => setPending({ kind: 'create' })}>
      <PlusIcon aria-hidden="true" />
      {t('holidays.addGroup')}
    </Button>
  )

  return (
    <>
      <PageHeader
        help={pageHelp.groupHolidays}
        title={t('holidays.groupTitle')}
        description={t('holidays.groupDescription')}
        actions={isDesktop ? addButton : undefined}
      />
      <HolidayToolbar
        year={year}
        search={search}
        onSearchChange={onSearchChange}
        showStatus
        isDesktop={isDesktop}
      />
      <QueryStates
        query={holidays}
        loading={
          <div className="grid gap-2" aria-busy="true">
            <Skeleton className="h-6 w-32" />
            <Skeleton className="h-20 w-full rounded-xl" />
            <Skeleton className="h-20 w-full rounded-xl" />
          </div>
        }
      >
        {items.length === 0 ? (
          <EmptyState
            illustration="empty"
            title={t('holidays.empty', { year })}
            description={t('holidays.emptyGroupDescription')}
            action={isDesktop ? addButton : undefined}
          />
        ) : isDesktop ? (
          <div className="overflow-hidden rounded-xl border bg-card">
            <Table className="table-fixed">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-48 px-4">{t('holidays.columns.date')}</TableHead>
                  <TableHead>{t('holidays.columns.name')}</TableHead>
                  <TableHead className="w-40">{t('holidays.columns.type')}</TableHead>
                  <TableHead className="w-20 px-4 text-right">
                    <span className="sr-only">{t('holidays.columns.actions')}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((holiday) => (
                  <TableRow key={holiday.id}>
                    <TableCell className="px-4 tabular-nums">
                      {formatLongDay(holiday.date, language)}
                    </TableCell>
                    <TableCell>
                      <div className="flex min-w-0 flex-col items-start gap-1">
                        <span className="max-w-full font-medium text-pretty">{holiday.name}</span>
                        {holiday.archivedAt && <HolidayArchivedBadge />}
                      </div>
                    </TableCell>
                    <TableCell>
                      <HolidayTypeBadge type={holiday.type} />
                    </TableCell>
                    <TableCell className="px-4 text-right">{actionsOf(holiday)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <HolidayMonthLists
            items={items}
            renderRow={(holiday) => (
              <HolidayRow
                key={holiday.id}
                leading={<DateChip date={holiday.date} muted={holiday.archivedAt !== null} />}
                title={holiday.name}
                date={formatLongDay(holiday.date, language)}
                badges={
                  <>
                    <HolidayTypeBadge type={holiday.type} />
                    {holiday.archivedAt && <HolidayArchivedBadge />}
                  </>
                }
                trailing={actionsOf(holiday)}
              />
            )}
          />
        )}
      </QueryStates>
      {!isDesktop && <StickyActionBar>{addButton}</StickyActionBar>}

      <HolidayFormDialog
        scope="group"
        open={pending?.kind === 'create' || pending?.kind === 'edit'}
        onOpenChange={(open) => {
          if (!open) setPending(undefined)
        }}
        holiday={pending?.kind === 'edit' ? pending.holiday : undefined}
      />
      <ConfirmSheet
        open={pending?.kind === 'archive'}
        onOpenChange={(open) => {
          if (!open) setPending(undefined)
        }}
        title={
          pending?.kind === 'archive'
            ? t('holidays.archiveTitle', { name: pending.holiday.name })
            : ''
        }
        description={t('holidays.archiveGroupDescription')}
        confirmLabel={t('holidays.archive')}
        destructive
        onConfirm={() => {
          if (pending?.kind !== 'archive') return
          const { holiday } = pending
          void run(
            () => archive.mutateAsync({ id: holiday.id }),
            t('holidays.archived', { name: holiday.name }),
          )
        }}
      />
    </>
  )
}
