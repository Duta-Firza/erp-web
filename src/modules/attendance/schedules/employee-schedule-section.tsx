import { CalendarClockIcon, CalendarSyncIcon, HistoryIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  useGetEmployeeSchedule,
  useListEmployeeSchedules,
  useListWorkSchedules,
} from '@/api/generated/endpoints/attendance/attendance'
import type { Employee, EmployeeSchedule } from '@/api/generated/model'
import { problemMessage } from '@/api/problem-message'
import { EmptyState } from '@/components/empty-state'
import { FormField } from '@/components/form-field'
import { List, ListItem } from '@/components/list'
import { QueryStates } from '@/components/query-states'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDay, isDay, todayIn, useCompanyTimezone } from '@/modules/people/dates'
import { EffectiveDateField, useAssignSchedule, useFailureReason } from './assign-schedule'
import { useWeekSummary } from './schedule-format'

interface EmployeeScheduleSectionProps {
  employee: Employee
  /** `attendance.schedule.manage`, and the employment is active. */
  canManage: boolean
}

/**
 * "Jadwal kerja" on the employee detail (ATT-02): the schedule in force today (an assignment or
 * the company default), the next change, the history, and "Ubah jadwal" for managers.
 */
export function EmployeeScheduleSection({ employee, canManage }: EmployeeScheduleSectionProps) {
  const { t, i18n } = useTranslation('attendance')
  const language = i18n.resolvedLanguage ?? 'id'
  const summary = useWeekSummary()
  const timezone = useCompanyTimezone()
  const today = todayIn(timezone)
  const current = useGetEmployeeSchedule(employee.id)
  const history = useListEmployeeSchedules(employee.id)
  const [changing, setChanging] = useState(false)
  const entries = history.data?.data ?? []
  const upcoming = entries
    .filter((entry) => entry.effectiveFrom > today)
    .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))
  const past = entries.filter((entry) => entry.effectiveFrom <= today)
  const range = (entry: EmployeeSchedule) =>
    entry.effectiveTo
      ? t('schedules.employee.range', {
          from: formatDay(entry.effectiveFrom, language),
          to: formatDay(entry.effectiveTo, language),
        })
      : t('schedules.employee.openRange', { from: formatDay(entry.effectiveFrom, language) })

  return (
    <div className="grid max-w-3xl gap-4">
      <Card>
        <CardContent className="grid gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h2 className="text-base font-semibold">{t('schedules.employee.current')}</h2>
            {canManage && (
              <Button type="button" variant="outline" onClick={() => setChanging(true)}>
                <CalendarSyncIcon aria-hidden="true" />
                {t('schedules.employee.change')}
              </Button>
            )}
          </div>
          <QueryStates
            query={current}
            loading={<Skeleton className="h-16 w-full rounded-lg" aria-busy="true" />}
          >
            {current.data?.schedule ? (
              <div className="grid gap-1.5">
                <p className="font-medium">
                  {current.data.source === 'default'
                    ? t('schedules.employee.defaultName', { name: current.data.schedule.name })
                    : current.data.schedule.name}
                </p>
                <p className="text-sm text-pretty text-muted-foreground tabular-nums">
                  {summary(current.data.schedule.days)}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <StatusBadge status="info" icon={CalendarClockIcon}>
                    {t(`schedules.types.${current.data.schedule.type}`)}
                  </StatusBadge>
                  {current.data.assignment && (
                    <StatusBadge status="neutral" icon={HistoryIcon}>
                      {t('schedules.since', {
                        date: formatDay(current.data.assignment.effectiveFrom, language),
                      })}
                    </StatusBadge>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{t('schedules.employee.none')}</p>
            )}
          </QueryStates>
          {upcoming.map((entry) => (
            <p
              key={entry.id}
              className="flex items-start gap-2 rounded-lg bg-info/12 px-3 py-2.5 text-sm font-medium text-info"
            >
              <CalendarSyncIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {t('schedules.employee.upcoming', {
                date: formatDay(entry.effectiveFrom, language),
                name: entry.schedule.name,
              })}
            </p>
          ))}
        </CardContent>
      </Card>

      <section aria-labelledby={`${employee.id}-schedule-history`} className="grid gap-3">
        <h2 id={`${employee.id}-schedule-history`} className="text-base font-semibold">
          {t('schedules.employee.history')}
        </h2>
        <QueryStates
          query={history}
          loading={<Skeleton className="h-14 w-full rounded-xl" aria-busy="true" />}
        >
          {past.length === 0 ? (
            <EmptyState
              icon={HistoryIcon}
              title={t('schedules.employee.noHistory')}
              description={t('schedules.employee.noHistoryDescription')}
              className="py-8"
            />
          ) : (
            <List aria-label={t('schedules.employee.history')}>
              {past.map((entry) => (
                <ListItem
                  key={entry.id}
                  leading={<CalendarClockIcon />}
                  title={entry.schedule.name}
                  description={range(entry)}
                />
              ))}
            </List>
          )}
        </QueryStates>
      </section>

      {canManage && (
        <ChangeScheduleSheet
          open={changing}
          onOpenChange={setChanging}
          employee={employee}
          currentScheduleId={current.data?.schedule?.id}
          today={today}
        />
      )}
    </div>
  )
}

interface ChangeScheduleSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  employee: Employee
  currentScheduleId: string | undefined
  today: string
}

/** "Ubah jadwal": another schedule from a date, for this one employee. */
function ChangeScheduleSheet({
  open,
  onOpenChange,
  employee,
  currentScheduleId,
  today,
}: ChangeScheduleSheetProps) {
  const { t, i18n } = useTranslation('attendance')
  const { t: tc } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'id'
  const formId = useId()
  const reason = useFailureReason()
  const assign = useAssignSchedule()
  const schedules = useListWorkSchedules(undefined, { query: { enabled: open } })
  const options = (schedules.data?.data ?? []).filter((schedule) => !schedule.archivedAt)
  const [scheduleId, setScheduleId] = useState('')
  const [date, setDate] = useState(today)
  const [errors, setErrors] = useState<{ schedule?: string; date?: string }>({})

  useEffect(() => {
    if (open) {
      setScheduleId('')
      setDate(today)
      setErrors({})
    }
  }, [open, today])

  const submit = async () => {
    const next = {
      schedule: scheduleId === '' ? t('schedules.employee.chooseSchedule') : undefined,
      date: isDay(date) ? undefined : t('schedules.assign.dateRequired'),
    }
    setErrors(next)
    if (next.schedule || next.date) return
    const chosen = options.find((schedule) => schedule.id === scheduleId)
    try {
      const outcome = await assign.run(scheduleId, [employee.id], date)
      const failure = outcome.failed[0]
      if (failure) {
        setErrors({ date: reason(failure.code) })
        return
      }
      toast.success(
        t('schedules.employee.changed', {
          name: chosen?.name ?? '',
          date: formatDay(date, language),
        }),
      )
      onOpenChange(false)
    } catch (error) {
      toast.error(problemMessage(tc, error))
    }
  }

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('schedules.employee.changeTitle', { name: employee.person.fullName })}
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {tc('actions.cancel')}
          </Button>
          <Button type="submit" form={formId} disabled={assign.isPending}>
            {assign.isPending ? tc('actions.saving') : tc('actions.save')}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        className="grid gap-5"
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <FormField label={t('schedules.employee.schedule')} error={errors.schedule} required>
          <NativeSelect
            value={scheduleId}
            disabled={schedules.isPending}
            onChange={(event) => {
              setScheduleId(event.target.value)
              setErrors((previous) => ({ ...previous, schedule: undefined }))
            }}
          >
            <NativeSelectOption value="">
              {t('schedules.employee.chooseSchedule')}
            </NativeSelectOption>
            {options.map((schedule) => (
              <NativeSelectOption key={schedule.id} value={schedule.id}>
                {schedule.id === currentScheduleId
                  ? t('schedules.employee.currentOption', { name: schedule.name })
                  : schedule.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FormField>
        <EffectiveDateField
          value={date}
          onChange={(next) => {
            setDate(next)
            setErrors((previous) => ({ ...previous, date: undefined }))
          }}
          today={today}
          error={errors.date}
        />
      </form>
    </ResponsiveDialog>
  )
}
