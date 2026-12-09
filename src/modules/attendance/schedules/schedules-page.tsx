import { Link, useNavigate } from '@tanstack/react-router'
import { CalendarClockIcon, PlusIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useListWorkSchedules } from '@/api/generated/endpoints/attendance/attendance'
import type { MeCompany, WorkSchedule } from '@/api/generated/model'
import { useActiveCompany } from '@/app/navigation'
import { EmptyState } from '@/components/empty-state'
import { List, ListItem } from '@/components/list'
import { PageHeader } from '@/components/page-header'
import { NoAccessState, QueryStates } from '@/components/query-states'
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
import { pageHelp } from '@/modules/help/content/page-help'
import { useCan } from '@/modules/iam/permissions'
import { ScheduleBadges, ScheduleDetail } from './schedule-detail'
import { ScheduleFormDialog } from './schedule-form-dialog'
import { useWeekSummary } from './schedule-format'

export interface SchedulesSearch {
  /** `all` also lists archived schedules. */
  status?: 'all'
  /** The schedule open beside the list (tablet) or the table (desktop). */
  schedule?: string
}

interface SchedulesPageProps {
  search: SchedulesSearch
  onSearchChange: (search: SchedulesSearch) => void
}

/**
 * "Jadwal kerja" (ATT-02): the company's work schedules. Cards that open the schedule's page on
 * phones, a list/detail split on tablets, and a table with a side panel on desktop.
 */
export function SchedulesPage(props: SchedulesPageProps) {
  const { t } = useTranslation('attendance')
  const company = useActiveCompany()
  const can = useCan()
  if (!company || !can('attendance.schedule.read', company.id)) {
    return (
      <>
        <PageHeader help={pageHelp.schedules} title={t('schedules.title')} />
        <NoAccessState />
      </>
    )
  }
  return <Schedules company={company} {...props} />
}

function Schedules({
  company,
  search,
  onSearchChange,
}: SchedulesPageProps & { company: MeCompany }) {
  const { t } = useTranslation('attendance')
  const can = useCan()
  const navigate = useNavigate()
  const isTablet = useMediaQuery(mediaQueries.md)
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const summary = useWeekSummary()
  const archivedId = useId()
  const canManage = can('attendance.schedule.manage', company.id)
  const [creating, setCreating] = useState(false)
  const code = company.code.toLowerCase()
  const schedules = useListWorkSchedules({
    includeArchived: search.status === 'all' ? 'true' : undefined,
  })
  const items = schedules.data?.data ?? []
  const open = isTablet ? search.schedule : undefined

  const openSchedule = (id: string) => onSearchChange({ ...search, schedule: id })
  const employees = (schedule: WorkSchedule) =>
    t('schedules.employeeCount', { count: schedule.assignedEmployeeCount })
  const addButton = canManage && (
    <Button type="button" onClick={() => setCreating(true)}>
      <PlusIcon aria-hidden="true" />
      {t('schedules.add')}
    </Button>
  )

  const list = (
    <QueryStates
      query={schedules}
      loading={
        <div className="grid gap-2" aria-busy="true">
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-20 w-full rounded-xl" />
        </div>
      }
    >
      {items.length === 0 ? (
        <EmptyState
          illustration="empty"
          title={t('schedules.empty')}
          description={canManage ? t('schedules.emptyDescription') : undefined}
          action={isDesktop ? addButton || undefined : undefined}
        />
      ) : isDesktop ? (
        <div className="overflow-hidden rounded-xl border bg-card">
          <Table className="table-fixed">
            <TableHeader>
              <TableRow>
                <TableHead className="px-4">{t('schedules.columns.name')}</TableHead>
                {!open && <TableHead>{t('schedules.columns.days')}</TableHead>}
                <TableHead className="w-28 px-4 text-right">
                  {t('schedules.columns.employees')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((schedule) => (
                <TableRow
                  key={schedule.id}
                  aria-current={search.schedule === schedule.id ? 'true' : undefined}
                  className="aria-[current=true]:shadow-[inset_3px_0_0_var(--primary)]"
                >
                  <TableCell className="px-4">
                    <div className="flex min-w-0 flex-col items-start gap-1.5">
                      <Link
                        to="/$company/settings/schedules"
                        params={{ company: code }}
                        search={{ ...search, schedule: schedule.id }}
                        replace
                        className="max-w-full truncate font-medium underline-offset-4 hover:underline"
                      >
                        {schedule.name}
                      </Link>
                      <div className="flex flex-wrap gap-1.5">
                        <ScheduleBadges schedule={schedule} />
                      </div>
                    </div>
                  </TableCell>
                  {!open && (
                    <TableCell className="text-sm text-pretty tabular-nums">
                      {summary(schedule.days)}
                    </TableCell>
                  )}
                  <TableCell className="px-4 text-right text-sm tabular-nums">
                    {schedule.assignedEmployeeCount}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <List aria-label={t('schedules.list')}>
          {items.map((schedule) => (
            <ListItem
              key={schedule.id}
              leading={<CalendarClockIcon />}
              title={schedule.name}
              description={`${summary(schedule.days)} · ${employees(schedule)}`}
              wrapDescription
              meta={<ScheduleBadges schedule={schedule} />}
              // The open schedule gets an accent edge, not a fill: its badges keep their contrast.
              className={open === schedule.id ? 'shadow-[inset_3px_0_0_var(--primary)]' : undefined}
              {...(isTablet
                ? { onClick: () => openSchedule(schedule.id) }
                : {
                    to: '/$company/settings/schedules/$scheduleId' as const,
                    params: { company: code, scheduleId: schedule.id },
                  })}
            />
          ))}
        </List>
      )}
    </QueryStates>
  )

  return (
    <>
      <PageHeader
        help={pageHelp.schedules}
        title={t('schedules.title')}
        description={t('schedules.description')}
        actions={isDesktop ? addButton : undefined}
      />
      {!canManage && (
        <p className="mb-4 rounded-lg bg-info/12 px-3 py-2.5 text-sm font-medium text-info">
          {t('schedules.readOnly')}
        </p>
      )}
      {canManage && (
        <div className="mb-4 flex min-h-11 items-center gap-3">
          <Switch
            id={archivedId}
            checked={search.status === 'all'}
            onCheckedChange={(checked) =>
              onSearchChange({ ...search, status: checked ? 'all' : undefined })
            }
          />
          <Label htmlFor={archivedId}>{t('schedules.showArchived')}</Label>
        </div>
      )}
      {open ? (
        <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
          <div className="min-w-0">{list}</div>
          <aside
            aria-label={t('schedules.detail')}
            className="min-w-0 rounded-xl border bg-card p-4 md:sticky md:top-(--sticky-top)"
          >
            <ScheduleDetail
              key={open}
              scheduleId={open}
              variant="panel"
              tabs={isDesktop}
              onClose={() => onSearchChange({ ...search, schedule: undefined })}
            />
          </aside>
        </div>
      ) : (
        list
      )}
      {!isDesktop && addButton && <StickyActionBar>{addButton}</StickyActionBar>}
      {canManage && (
        <ScheduleFormDialog
          open={creating}
          onOpenChange={setCreating}
          onCreated={(created) => {
            if (isTablet) openSchedule(created.id)
            else
              void navigate({
                to: '/$company/settings/schedules/$scheduleId',
                params: { company: code, scheduleId: created.id },
              })
          }}
        />
      )}
    </>
  )
}
