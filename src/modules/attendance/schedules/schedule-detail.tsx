import { useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  ArrowLeftIcon,
  CalendarClockIcon,
  EllipsisVerticalIcon,
  PencilIcon,
  StarIcon,
  UserPlusIcon,
  UsersIcon,
  XIcon,
} from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  getGetWorkScheduleQueryKey,
  getListScheduleAssignmentsQueryKey,
  getListWorkSchedulesQueryKey,
  listScheduleAssignments,
  useArchiveWorkSchedule,
  useGetWorkSchedule,
  useMakeDefaultWorkSchedule,
  useRestoreWorkSchedule,
} from '@/api/generated/endpoints/attendance/attendance'
import { getGetCompanySettingsQueryKey } from '@/api/generated/endpoints/company/company'
import type { WorkSchedule } from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { useCursorList } from '@/api/use-cursor-list'
import { useActiveCompany } from '@/app/navigation'
import { ConfirmSheet } from '@/components/confirm-sheet'
import { EmptyState } from '@/components/empty-state'
import { List, ListItem } from '@/components/list'
import { PageHeader } from '@/components/page-header'
import { QueryStates } from '@/components/query-states'
import { SegmentedControl } from '@/components/segmented-control'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { isoWeekdays } from '@/components/weekday-picker'
import { useDocumentTitle } from '@/lib/use-document-title'
import { useCan } from '@/modules/iam/permissions'
import { formatDay } from '@/modules/people/dates'
import { AssignScheduleFlow } from './assign-schedule'
import { ScheduleFormDialog } from './schedule-form-dialog'
import { dayTimes, formatDuration, weekKey } from './schedule-format'

/** "Tetap" or "Fleksibel", and "Default" and "Diarsipkan" when they apply. */
export function ScheduleBadges({ schedule }: { schedule: WorkSchedule }) {
  const { t } = useTranslation('attendance')
  return (
    <>
      <StatusBadge status="info" icon={CalendarClockIcon}>
        {t(`schedules.types.${schedule.type}`)}
      </StatusBadge>
      {schedule.isDefault && (
        <StatusBadge status="success" icon={StarIcon}>
          {t('schedules.defaultBadge')}
        </StatusBadge>
      )}
      {schedule.archivedAt && (
        <StatusBadge status="neutral" icon={ArchiveIcon}>
          {t('schedules.archivedBadge')}
        </StatusBadge>
      )}
    </>
  )
}

interface ScheduleDetailProps {
  scheduleId: string
  /** `page`: its own screen on phones. `panel`: beside the list (tablet) or the table (desktop). */
  variant: 'page' | 'panel'
  /** Desktop: the days and the employees in tabs. */
  tabs?: boolean
  onClose?: () => void
}

/**
 * One work schedule (ATT-02): its days and rules, then its current and upcoming employees with
 * "Tetapkan ke pegawai", and for managers edit, "Jadikan default", archive and restore.
 */
export function ScheduleDetail({
  scheduleId,
  variant,
  tabs = false,
  onClose,
}: ScheduleDetailProps) {
  const { t } = useTranslation('attendance')
  const company = useActiveCompany()
  const schedule = useGetWorkSchedule(scheduleId)
  const notFound = isApiProblem(schedule.error) && schedule.error.status === 404
  const code = company?.code.toLowerCase() ?? ''

  const back =
    variant === 'page' ? (
      <Button variant="ghost" className="-ml-3 mb-2 text-muted-foreground" asChild>
        <Link to="/$company/settings/schedules" params={{ company: code }}>
          <ArrowLeftIcon aria-hidden="true" />
          {t('schedules.title')}
        </Link>
      </Button>
    ) : (
      <div className="-mt-1 -mr-2 flex justify-end">
        <Button type="button" variant="ghost" size="icon" onClick={onClose}>
          <XIcon aria-hidden="true" />
          <span className="sr-only">{t('schedules.closeDetail')}</span>
        </Button>
      </div>
    )

  if (schedule.data && company) {
    return (
      <>
        {back}
        <Detail schedule={schedule.data} variant={variant} tabs={tabs} companyId={company.id} />
      </>
    )
  }
  return (
    <>
      {back}
      {notFound ? (
        <>
          {variant === 'page' && <PageHeader title={t('schedules.notFound')} />}
          <EmptyState icon={CalendarClockIcon} title={t('schedules.notFound')} />
        </>
      ) : (
        <QueryStates
          query={schedule}
          loading={
            <div className="grid gap-4" aria-busy="true">
              <Skeleton className="h-12 w-2/3 rounded-xl" />
              <Skeleton className="h-56 w-full rounded-xl" />
            </div>
          }
        >
          {null}
        </QueryStates>
      )}
    </>
  )
}

interface DetailProps {
  schedule: WorkSchedule
  variant: 'page' | 'panel'
  tabs: boolean
  companyId: string
}

type Pending = 'edit' | 'archive' | 'assign'

function Detail({ schedule, variant, tabs, companyId }: DetailProps) {
  const { t } = useTranslation('attendance')
  const { t: tc } = useTranslation()
  const can = useCan()
  const queryClient = useQueryClient()
  const canManage = can('attendance.schedule.manage', companyId)
  const archived = schedule.archivedAt !== null
  const [pending, setPending] = useState<Pending>()
  const makeDefault = useMakeDefaultWorkSchedule()
  const archive = useArchiveWorkSchedule()
  const restore = useRestoreWorkSchedule()
  const busy = makeDefault.isPending || archive.isPending || restore.isPending

  const run = async (action: () => Promise<WorkSchedule>, success: string) => {
    try {
      const saved = await action()
      queryClient.setQueryData(getGetWorkScheduleQueryKey(saved.id), saved)
      await queryClient.invalidateQueries({ queryKey: getListWorkSchedulesQueryKey() })
      if (saved.isDefault) {
        void queryClient.invalidateQueries({ queryKey: getGetCompanySettingsQueryKey() })
      }
      toast.success(success)
    } catch (error) {
      toast.error(problemMessage(tc, error))
    }
  }

  const Heading = variant === 'page' ? 'h1' : 'h2'
  const header = (
    <div className="grid gap-3">
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <Heading
            className={
              variant === 'page'
                ? 'text-2xl font-semibold tracking-tight break-words md:text-3xl'
                : 'text-xl font-semibold break-words'
            }
          >
            {schedule.name}
          </Heading>
          <p className="font-mono text-sm text-muted-foreground">{schedule.code}</p>
        </div>
        {canManage && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="ghost" size="icon" disabled={busy}>
                <EllipsisVerticalIcon aria-hidden="true" />
                <span className="sr-only">{t('schedules.actions', { name: schedule.name })}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              {!archived && (
                <DropdownMenuItem onSelect={() => setPending('edit')}>
                  <PencilIcon aria-hidden="true" />
                  {t('schedules.edit')}
                </DropdownMenuItem>
              )}
              {!archived && !schedule.isDefault && (
                <DropdownMenuItem
                  onSelect={() =>
                    void run(
                      () => makeDefault.mutateAsync({ id: schedule.id }),
                      t('schedules.madeDefault', { name: schedule.name }),
                    )
                  }
                >
                  <StarIcon aria-hidden="true" />
                  {t('schedules.makeDefault')}
                </DropdownMenuItem>
              )}
              {archived ? (
                <DropdownMenuItem
                  onSelect={() =>
                    void run(
                      () => restore.mutateAsync({ id: schedule.id }),
                      t('schedules.restored', { name: schedule.name }),
                    )
                  }
                >
                  <ArchiveRestoreIcon aria-hidden="true" />
                  {t('schedules.restore')}
                </DropdownMenuItem>
              ) : (
                !schedule.isDefault && (
                  <DropdownMenuItem variant="destructive" onSelect={() => setPending('archive')}>
                    <ArchiveIcon aria-hidden="true" />
                    {t('schedules.archive')}
                  </DropdownMenuItem>
                )
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5">
        <ScheduleBadges schedule={schedule} />
      </div>
      {schedule.isDefault && (
        <p className="text-sm text-muted-foreground">{t('schedules.defaultHint')}</p>
      )}
      {canManage && !archived && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={() => setPending('edit')}>
            <PencilIcon aria-hidden="true" />
            {t('schedules.edit')}
          </Button>
          <Button type="button" variant="outline" onClick={() => setPending('assign')}>
            <UserPlusIcon aria-hidden="true" />
            {t('schedules.assignAction')}
          </Button>
        </div>
      )}
    </div>
  )
  const days = <ScheduleDays schedule={schedule} />
  const employees = <ScheduleEmployees schedule={schedule} companyId={companyId} />

  return (
    <div className="grid min-w-0 gap-6">
      {variant === 'page' && <DocumentTitle title={schedule.name} />}
      {header}
      {tabs ? (
        <Tabs defaultValue="days">
          <TabsList aria-label={t('schedules.detailTabs')} className="w-full">
            <TabsTrigger value="days">{t('schedules.daysTab')}</TabsTrigger>
            <TabsTrigger value="employees">{t('schedules.employeesTab')}</TabsTrigger>
          </TabsList>
          <TabsContent value="days" className="pt-4">
            {days}
          </TabsContent>
          <TabsContent value="employees" className="pt-4">
            {employees}
          </TabsContent>
        </Tabs>
      ) : (
        <>
          <Section title={t('schedules.daysTab')}>{days}</Section>
          <Section title={t('schedules.employeesTab')}>{employees}</Section>
        </>
      )}

      {canManage && (
        <>
          <ScheduleFormDialog
            open={pending === 'edit'}
            onOpenChange={(open) => {
              if (!open) setPending(undefined)
            }}
            schedule={schedule}
          />
          <AssignScheduleFlow
            schedule={schedule}
            open={pending === 'assign'}
            onOpenChange={(open) => {
              if (!open) setPending(undefined)
            }}
          />
          <ConfirmSheet
            open={pending === 'archive'}
            onOpenChange={(open) => {
              if (!open) setPending(undefined)
            }}
            title={t('schedules.archiveTitle', { name: schedule.name })}
            description={t('schedules.archiveDescription')}
            confirmLabel={t('schedules.archive')}
            destructive
            onConfirm={() =>
              void run(
                () => archive.mutateAsync({ id: schedule.id }),
                t('schedules.archived', { name: schedule.name }),
              )
            }
          />
        </>
      )}
    </div>
  )
}

/** The browser tab title, for the schedule's own page only (a panel keeps the list's title). */
function DocumentTitle({ title }: { title: string }) {
  useDocumentTitle(title)
  return null
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-3">
      <h3 className="text-base font-semibold">{title}</h3>
      {children}
    </section>
  )
}

/** The seven weekdays with their times, then the break and grace periods. */
export function ScheduleDays({ schedule }: { schedule: WorkSchedule }) {
  const { t } = useTranslation('attendance')
  const { t: tc } = useTranslation()
  const rows: { label: string; value: string }[] = [
    { label: t('schedules.breakLabel'), value: formatDuration(t, schedule.breakMinutes) },
    { label: t('schedules.lateGraceLabel'), value: formatDuration(t, schedule.lateGraceMinutes) },
    ...(schedule.type === 'fixed'
      ? [
          {
            label: t('schedules.earlyOutGraceLabel'),
            value: formatDuration(t, schedule.earlyOutGraceMinutes),
          },
        ]
      : []),
  ]
  return (
    <div className="grid gap-4">
      <dl className="divide-y overflow-hidden rounded-xl border bg-card">
        {isoWeekdays.map((weekday) => {
          const day = schedule.days[weekKey(weekday)]
          return (
            <div key={weekday} className="flex min-h-11 items-center justify-between gap-3 px-4">
              <dt className="text-sm">{tc(`weekdays.long.${weekday}`)}</dt>
              <dd
                className={
                  day.working
                    ? 'text-right text-sm font-medium tabular-nums'
                    : 'text-sm text-muted-foreground'
                }
              >
                {day.working ? dayTimes(t, day) : t('schedules.dayOff')}
              </dd>
            </div>
          )
        })}
      </dl>
      <dl className="grid gap-2">
        {rows.map((row) => (
          <div key={row.label} className="flex items-center justify-between gap-3 text-sm">
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd className="tabular-nums">{row.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

type AssignmentStatus = 'current' | 'upcoming'

/** The schedule's current and upcoming employees, with "Tetapkan ke pegawai" for managers. */
function ScheduleEmployees({ schedule, companyId }: { schedule: WorkSchedule; companyId: string }) {
  const { t, i18n } = useTranslation('attendance')
  const { t: tc } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'id'
  const can = useCan()
  const company = useActiveCompany()
  const [status, setStatus] = useState<AssignmentStatus>('current')
  const params = { status, limit: 50 }
  const assignments = useCursorList({
    queryKey: getListScheduleAssignmentsQueryKey(schedule.id, params),
    fetchPage: (cursor, signal) =>
      listScheduleAssignments(schedule.id, { ...params, cursor }, { signal }),
  })
  const items = assignments.items ?? []
  const linkToPeople = can('people.employee.read', companyId)
  const code = company?.code.toLowerCase() ?? ''

  return (
    <div className="grid gap-3">
      <SegmentedControl
        label={t('schedules.employeesFilter')}
        value={status}
        onValueChange={setStatus}
        options={[
          { value: 'current', label: t('schedules.current') },
          { value: 'upcoming', label: t('schedules.upcoming') },
        ]}
      />
      <QueryStates
        query={assignments}
        loading={
          <div className="grid gap-2" aria-busy="true">
            <Skeleton className="h-14 w-full rounded-xl" />
            <Skeleton className="h-14 w-full rounded-xl" />
          </div>
        }
      >
        {items.length === 0 ? (
          <EmptyState
            icon={UsersIcon}
            title={status === 'current' ? t('schedules.noCurrent') : t('schedules.noUpcoming')}
            description={schedule.isDefault ? t('schedules.defaultHint') : undefined}
            className="py-8"
          />
        ) : (
          <div className="grid gap-3">
            <List aria-label={t('schedules.employeesList')}>
              {items.map((assignment) => {
                const range =
                  status === 'current'
                    ? t('schedules.since', { date: formatDay(assignment.effectiveFrom, language) })
                    : t('schedules.startsOn', {
                        date: formatDay(assignment.effectiveFrom, language),
                      })
                const until = assignment.effectiveTo
                  ? t('schedules.until', { date: formatDay(assignment.effectiveTo, language) })
                  : undefined
                return (
                  <ListItem
                    key={assignment.id}
                    title={assignment.employee.fullName}
                    description={[assignment.employee.employeeNo, range, until]
                      .filter(Boolean)
                      .join(' · ')}
                    wrapDescription
                    {...(linkToPeople && {
                      to: '/$company/people/$employeeId' as const,
                      params: { company: code, employeeId: assignment.employee.id },
                    })}
                  />
                )
              })}
            </List>
            {assignments.hasNextPage && (
              <Button
                type="button"
                variant="outline"
                className="justify-self-center"
                disabled={assignments.isFetchingNextPage}
                onClick={() => void assignments.fetchNextPage()}
              >
                {tc('actions.loadMore')}
              </Button>
            )}
          </div>
        )}
      </QueryStates>
    </div>
  )
}
