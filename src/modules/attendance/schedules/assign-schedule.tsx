import { useQueryClient } from '@tanstack/react-query'
import { TriangleAlertIcon, UserXIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  getListWorkSchedulesQueryKey,
  useAssignWorkSchedule,
} from '@/api/generated/endpoints/attendance/attendance'
import type { AssignScheduleResult, ScheduleAssignmentFailureCode } from '@/api/generated/model'
import { problemMessage } from '@/api/problem-message'
import { FormField } from '@/components/form-field'
import { List, ListItem } from '@/components/list'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatDay, isDay, todayIn, useCompanyTimezone } from '@/modules/people/dates'
import { EmployeeSelectDialog, type PickedEmployee } from '@/modules/people/employee-picker'

/** The API's bulk limit for one assignment request. */
const MAX_EMPLOYEES = 200

/**
 * Assigns a schedule and refreshes what shows assignments: the schedule list (its counts), the
 * schedule's employees and the employees' own schedules.
 */
export function useAssignSchedule() {
  const queryClient = useQueryClient()
  const assign = useAssignWorkSchedule()
  const run = async (
    scheduleId: string,
    employeeIds: string[],
    effectiveFrom: string,
  ): Promise<AssignScheduleResult> => {
    const result = await assign.mutateAsync({
      id: scheduleId,
      data: { employeeIds, effectiveFrom },
    })
    await queryClient.invalidateQueries({
      predicate: ({ queryKey }) => {
        const url = queryKey[0]
        return (
          typeof url === 'string' &&
          (url === getListWorkSchedulesQueryKey()[0] ||
            url.startsWith('/api/v1/work-schedules/') ||
            /^\/api\/v1\/employees\/[^/]+\/schedules?$/.test(url))
        )
      },
    })
    return result
  }
  return { run, isPending: assign.isPending }
}

/** A failed employee's reason in words. */
export function useFailureReason(): (code: ScheduleAssignmentFailureCode) => string {
  const { t } = useTranslation('attendance')
  return (code) => t(`schedules.assign.failures.${code}`)
}

interface EffectiveDateFieldProps {
  value: string
  onChange: (value: string) => void
  today: string
  error?: string
}

/** The date a schedule applies from, warning when it is in the past (days are recomputed). */
export function EffectiveDateField({ value, onChange, today, error }: EffectiveDateFieldProps) {
  const { t } = useTranslation('attendance')
  const warningId = useId()
  const past = isDay(value) && value < today
  return (
    <div className="grid gap-3">
      <FormField
        label={t('schedules.assign.effectiveFrom')}
        description={t('schedules.assign.effectiveFromHint')}
        describedBy={past ? warningId : undefined}
        error={error}
        required
      >
        <Input
          type="date"
          min="2000-01-01"
          max="2100-12-31"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      </FormField>
      {past && (
        <p
          id={warningId}
          className="flex items-start gap-2 rounded-lg bg-warning/12 px-3 py-2.5 text-sm font-medium text-warning"
        >
          <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t('schedules.assign.pastWarning')}
        </p>
      )}
    </div>
  )
}

interface AssignScheduleFlowProps {
  schedule: { id: string; name: string }
  open: boolean
  onOpenChange: (open: boolean) => void
}

type Step = 'pick' | 'date' | 'result'

/**
 * "Tetapkan ke pegawai" (ATT-02): pick employees in select mode, then the effective date in a
 * bottom sheet, then the outcome. Employees the API skips are listed with the reason.
 */
export function AssignScheduleFlow({ schedule, open, onOpenChange }: AssignScheduleFlowProps) {
  const { t, i18n } = useTranslation('attendance')
  const { t: tc } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'id'
  const timezone = useCompanyTimezone()
  const formId = useId()
  const reason = useFailureReason()
  const assign = useAssignSchedule()
  const [step, setStep] = useState<Step>('pick')
  const [picked, setPicked] = useState<PickedEmployee[]>([])
  const [date, setDate] = useState('')
  const [dateError, setDateError] = useState<string>()
  const [result, setResult] = useState<AssignScheduleResult>()
  const today = todayIn(timezone)

  useEffect(() => {
    if (open) {
      setStep('pick')
      setPicked([])
      setDate(todayIn(timezone))
      setDateError(undefined)
      setResult(undefined)
    }
  }, [open, timezone])

  const close = () => onOpenChange(false)
  const submit = async () => {
    if (!isDay(date)) {
      setDateError(t('schedules.assign.dateRequired'))
      return
    }
    try {
      const outcome = await assign.run(
        schedule.id,
        picked.map((employee) => employee.id),
        date,
      )
      const message = t('schedules.assign.done', {
        count: outcome.assigned.length,
        name: schedule.name,
        date: formatDay(date, language),
      })
      if (outcome.failed.length === 0) {
        toast.success(message)
        close()
      } else {
        setResult(outcome)
        setStep('result')
      }
    } catch (error) {
      toast.error(problemMessage(tc, error))
    }
  }
  const nameOf = (employeeId: string) => picked.find((employee) => employee.id === employeeId)

  return (
    <>
      <EmployeeSelectDialog
        open={open && step === 'pick'}
        onOpenChange={(next) => {
          if (!next) close()
        }}
        title={t('schedules.assign.title', { name: schedule.name })}
        description={t('schedules.assign.pickDescription')}
        max={MAX_EMPLOYEES}
        confirmLabel={t('schedules.assign.next')}
        onConfirm={(employees) => {
          setPicked(employees)
          setStep('date')
        }}
      />
      <ResponsiveDialog
        open={open && step === 'date'}
        onOpenChange={(next) => {
          if (!next) close()
        }}
        title={t('schedules.assign.dateTitle')}
        description={t('schedules.assign.dateDescription', {
          count: picked.length,
          name: schedule.name,
        })}
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setStep('pick')}>
              {tc('actions.back')}
            </Button>
            <Button type="submit" form={formId} disabled={assign.isPending}>
              {assign.isPending ? tc('actions.saving') : t('schedules.assign.submit')}
            </Button>
          </>
        }
      >
        <form
          id={formId}
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
        >
          <EffectiveDateField
            value={date}
            onChange={(next) => {
              setDate(next)
              setDateError(undefined)
            }}
            today={today}
            error={dateError}
          />
        </form>
      </ResponsiveDialog>
      <ResponsiveDialog
        open={open && step === 'result' && result !== undefined}
        onOpenChange={(next) => {
          if (!next) close()
        }}
        title={t('schedules.assign.partialTitle')}
        description={
          result
            ? t('schedules.assign.partialDescription', {
                assigned: result.assigned.length,
                failed: result.failed.length,
              })
            : undefined
        }
        footer={
          <Button type="button" onClick={close}>
            {tc('actions.close')}
          </Button>
        }
      >
        <List aria-label={t('schedules.assign.failedList')}>
          {result?.failed.map((failure) => {
            const employee = nameOf(failure.employeeId)
            return (
              <ListItem
                key={failure.employeeId}
                leading={<UserXIcon />}
                title={employee?.fullName ?? failure.employeeId}
                description={[employee?.employeeNo, reason(failure.code)]
                  .filter(Boolean)
                  .join(' · ')}
                wrapDescription
              />
            )
          })}
        </List>
      </ResponsiveDialog>
    </>
  )
}
