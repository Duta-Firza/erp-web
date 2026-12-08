import { useQueryClient } from '@tanstack/react-query'
import { CircleCheckIcon, PlusIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  getListHolidaysQueryKey,
  useArchiveHoliday,
  useListHolidays,
  useRestoreHoliday,
  useSetHolidayObservance,
} from '@/api/generated/endpoints/attendance/attendance'
import type { HolidayCalendarEntry, MeCompany } from '@/api/generated/model'
import { problemMessage } from '@/api/problem-message'
import { useActiveCompany } from '@/app/navigation'
import { ConfirmSheet } from '@/components/confirm-sheet'
import { DateChip } from '@/components/date-chip'
import { EmptyState } from '@/components/empty-state'
import { FormField } from '@/components/form-field'
import { PageHeader } from '@/components/page-header'
import { NoAccessState, QueryStates } from '@/components/query-states'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { StatusBadge } from '@/components/status-badge'
import { StickyActionBar } from '@/components/sticky-action-bar'
import { Button } from '@/components/ui/button'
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
import { Textarea } from '@/components/ui/textarea'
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

interface CompanyHolidaysPageProps {
  search: HolidaysSearch
  onSearchChange: (search: HolidaysSearch) => void
}

/**
 * "Hari libur" (ATT-01): the company's effective calendar for a year. Group holidays come with
 * the "Diliburkan" switch (the company may work on them), company holidays with edit and archive.
 * Month lists below 1024 px, a table on desktop. Readable with `attendance.holiday.read`.
 */
export function CompanyHolidaysPage(props: CompanyHolidaysPageProps) {
  const { t } = useTranslation('attendance')
  const company = useActiveCompany()
  const can = useCan()
  if (!company || !can('attendance.holiday.read', company.id)) {
    return (
      <>
        <PageHeader help={pageHelp.holidays} title={t('holidays.title')} />
        <NoAccessState />
      </>
    )
  }
  return <CompanyHolidays company={company} {...props} />
}

type Pending =
  | { kind: 'edit'; holiday: EditableHoliday }
  | { kind: 'create' }
  | { kind: 'archive'; holiday: HolidayCalendarEntry }
  | { kind: 'exclude'; holiday: HolidayCalendarEntry }

function CompanyHolidays({
  company,
  search,
  onSearchChange,
}: CompanyHolidaysPageProps & { company: MeCompany }) {
  const { t, i18n } = useTranslation('attendance')
  const { t: tc } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'id'
  const can = useCan()
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const queryClient = useQueryClient()
  const canManage = can('attendance.holiday.manage', company.id)
  const [pending, setPending] = useState<Pending>()
  const params = {
    year: search.year,
    includeArchived: canManage && search.status === 'all' ? ('true' as const) : undefined,
  }
  const calendar = useListHolidays(params)
  const archive = useArchiveHoliday()
  const restore = useRestoreHoliday()
  const observance = useSetHolidayObservance()
  const items = calendar.data?.data ?? []
  const year = search.year ?? calendar.data?.year
  const busy = archive.isPending || restore.isPending || observance.isPending

  const refresh = () => queryClient.invalidateQueries({ queryKey: getListHolidaysQueryKey() })
  const run = async (action: () => Promise<unknown>, success: string) => {
    try {
      await action()
      toast.success(success)
      await refresh()
    } catch (error) {
      toast.error(problemMessage(tc, error))
    }
  }
  const setObserved = (holiday: HolidayCalendarEntry, observed: boolean, reason?: string) =>
    run(
      () =>
        observance.mutateAsync({
          id: holiday.id,
          data: { observed, ...(!observed && { reason: reason || null }) },
        }),
      observed
        ? t('holidays.observance.on', { name: holiday.name })
        : t('holidays.observance.off', { name: holiday.name }),
    )
  const actionsOf = (holiday: HolidayCalendarEntry) =>
    canManage && holiday.scope === 'company' ? (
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
    ) : undefined
  const observedControl = (holiday: HolidayCalendarEntry) =>
    canManage && holiday.scope === 'group' ? (
      <div className="flex min-h-11 items-center lg:min-h-0">
        <Switch
          checked={holiday.observed}
          disabled={busy}
          aria-label={t('holidays.observedLabel', { name: holiday.name })}
          onCheckedChange={(next) => {
            if (next) void setObserved(holiday, true)
            else setPending({ kind: 'exclude', holiday })
          }}
        />
      </div>
    ) : (
      <ObservedBadge observed={holiday.observed} />
    )
  const badgesOf = (holiday: HolidayCalendarEntry) => (
    <>
      <HolidayTypeBadge type={holiday.type} />
      {!holiday.observed && <ObservedBadge observed={false} />}
      {holiday.archivedAt && <HolidayArchivedBadge />}
    </>
  )
  const noteOf = (holiday: HolidayCalendarEntry) =>
    !holiday.observed && holiday.exclusionReason
      ? t('holidays.exclusionReason', { reason: holiday.exclusionReason })
      : undefined

  const addButton = canManage && (
    <Button type="button" onClick={() => setPending({ kind: 'create' })}>
      <PlusIcon aria-hidden="true" />
      {t('holidays.addCompany')}
    </Button>
  )

  return (
    <>
      <PageHeader
        help={pageHelp.holidays}
        title={t('holidays.title')}
        description={t('holidays.description')}
        actions={isDesktop ? addButton : undefined}
      />
      {!canManage && (
        <p className="mb-4 rounded-lg bg-info/12 px-3 py-2.5 text-sm font-medium text-info">
          {t('holidays.readOnly')}
        </p>
      )}
      <HolidayToolbar
        year={year}
        search={search}
        onSearchChange={onSearchChange}
        showStatus={canManage}
        isDesktop={isDesktop}
      />
      <QueryStates
        query={calendar}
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
            description={t('holidays.emptyDescription')}
            action={isDesktop ? addButton || undefined : undefined}
          />
        ) : isDesktop ? (
          <div className="overflow-hidden rounded-xl border bg-card">
            <Table className="table-fixed">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-48 px-4">{t('holidays.columns.date')}</TableHead>
                  <TableHead>{t('holidays.columns.name')}</TableHead>
                  <TableHead className="w-40">{t('holidays.columns.type')}</TableHead>
                  <TableHead className="w-36">{t('holidays.columns.observed')}</TableHead>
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
                        {noteOf(holiday) && (
                          <span className="max-w-full text-sm text-pretty text-muted-foreground">
                            {noteOf(holiday)}
                          </span>
                        )}
                        {holiday.archivedAt && <HolidayArchivedBadge />}
                      </div>
                    </TableCell>
                    <TableCell>
                      <HolidayTypeBadge type={holiday.type} />
                    </TableCell>
                    <TableCell>{observedControl(holiday)}</TableCell>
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
                leading={
                  <DateChip
                    date={holiday.date}
                    muted={!holiday.observed || holiday.archivedAt !== null}
                  />
                }
                title={holiday.name}
                date={formatLongDay(holiday.date, language)}
                badges={badgesOf(holiday)}
                note={noteOf(holiday)}
                trailing={
                  holiday.scope === 'group'
                    ? canManage
                      ? observedControl(holiday)
                      : undefined
                    : actionsOf(holiday)
                }
              />
            )}
          />
        )}
      </QueryStates>
      {!isDesktop && addButton && <StickyActionBar>{addButton}</StickyActionBar>}

      {canManage && (
        <>
          <HolidayFormDialog
            scope="company"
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
            description={t('holidays.archiveDescription')}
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
          <ExclusionDialog
            holiday={pending?.kind === 'exclude' ? pending.holiday : undefined}
            pending={observance.isPending}
            onOpenChange={(open) => {
              if (!open) setPending(undefined)
            }}
            onConfirm={async (holiday, reason) => {
              await setObserved(holiday, false, reason)
              setPending(undefined)
            }}
          />
        </>
      )}
    </>
  )
}

/** Whether the company is off on the holiday: "Libur" or "Tetap bekerja". */
function ObservedBadge({ observed }: { observed: boolean }) {
  const { t } = useTranslation('attendance')
  return observed ? (
    <StatusBadge status="success" icon={CircleCheckIcon}>
      {t('holidays.observedYes')}
    </StatusBadge>
  ) : (
    <StatusBadge status="warning">{t('holidays.observedNo')}</StatusBadge>
  )
}

interface ExclusionDialogProps {
  /** The group holiday the company will work on, while the dialog is open. */
  holiday: HolidayCalendarEntry | undefined
  pending: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: (holiday: HolidayCalendarEntry, reason: string) => Promise<void>
}

/** Switching "Diliburkan" off: the company works that day, with an optional reason. */
function ExclusionDialog({ holiday, pending, onOpenChange, onConfirm }: ExclusionDialogProps) {
  const { t, i18n } = useTranslation('attendance')
  const { t: tc } = useTranslation()
  const formId = useId()
  const [reason, setReason] = useState('')
  const language = i18n.resolvedLanguage ?? 'id'

  return (
    <ResponsiveDialog
      open={holiday !== undefined}
      onOpenChange={(open) => {
        if (!open) setReason('')
        onOpenChange(open)
      }}
      title={holiday ? t('holidays.observance.title', { name: holiday.name }) : ''}
      description={
        holiday
          ? t('holidays.observance.description', { date: formatLongDay(holiday.date, language) })
          : undefined
      }
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {tc('actions.cancel')}
          </Button>
          <Button type="submit" form={formId} disabled={pending}>
            {t('holidays.observance.save')}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          if (holiday) {
            void onConfirm(holiday, reason.trim()).then(() => setReason(''))
          }
        }}
      >
        <FormField
          label={t('holidays.observance.reason')}
          description={t('holidays.observance.reasonHint')}
        >
          <Textarea
            rows={3}
            maxLength={200}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </FormField>
      </form>
    </ResponsiveDialog>
  )
}
