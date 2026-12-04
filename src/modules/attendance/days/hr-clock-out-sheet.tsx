import { type QueryClient, useQueryClient } from '@tanstack/react-query'
import { ClockAlertIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { fieldErrorMessage, problemFieldErrors } from '@/api/field-errors'
import { useRecordHrClockOut } from '@/api/generated/endpoints/attendance/attendance'
import { problemMessage } from '@/api/problem-message'
import { FormField } from '@/components/form-field'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { formatLongDay, formatTime } from '../dates'

/** The reason HR gives is stored as the event note (ATT-11). */
export const HR_REASON_MIN_LENGTH = 10
export const HR_REASON_MAX_LENGTH = 500

/** The incomplete day HR records a clock-out for. */
export interface IncompleteDay {
  employeeId: string
  employeeName: string
  /** The attendance day, `YYYY-MM-DD`. */
  date: string
  /** The open clock-in. */
  firstInAt: string | null
  /** The day's attendance timezone. */
  timezone: string
  /** ATT-12: a correction of the day waits for approval (it may conflict when approved). */
  pendingCorrection?: boolean
}

interface HrClockOutSheetProps {
  /** The day to record a clock-out for; undefined closes the sheet. */
  day: IncompleteDay | undefined
  onClose: () => void
}

interface Errors {
  time?: string
  reason?: string
}

/** Every attendance view may show the day: refetch days, months, the team and the reports. */
export function invalidateAttendance(queryClient: QueryClient): Promise<void> {
  return queryClient.invalidateQueries({
    predicate: (query) => {
      const [url] = query.queryKey
      return (
        typeof url === 'string' &&
        (url.startsWith('/api/v1/attendance/') || url.startsWith('/api/v1/me/attendance/'))
      )
    },
  })
}

/**
 * "Catat absen pulang" (ATT-11): an HR Admin records the missing clock-out of an incomplete day,
 * as a local time and a reason the employee can read. A bottom sheet on phones, a dialog from
 * 768 px. The API adds a new `hr` event, never an edit, and recomputes the day.
 */
export function HrClockOutSheet({ day, onClose }: HrClockOutSheetProps) {
  const { t, i18n } = useTranslation('attendance')
  const { t: tc } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'id'
  const formId = useId()
  const queryClient = useQueryClient()
  const record = useRecordHrClockOut()
  const [time, setTime] = useState('')
  const [reason, setReason] = useState('')
  const [errors, setErrors] = useState<Errors>({})

  const key = day ? `${day.employeeId}:${day.date}` : undefined
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset for each day opened
  useEffect(() => {
    setTime('')
    setReason('')
    setErrors({})
  }, [key])

  const validate = (): Errors => {
    const next: Errors = {}
    if (!/^\d{2}:\d{2}$/.test(time)) next.time = t('hrClockOut.timeRequired')
    if (reason.trim().length < HR_REASON_MIN_LENGTH) {
      next.reason = t('hrClockOut.reasonTooShort', { min: HR_REASON_MIN_LENGTH })
    }
    return next
  }

  const submit = async () => {
    if (!day) return
    const next = validate()
    setErrors(next)
    if (next.time || next.reason) return
    try {
      await record.mutateAsync({
        id: day.employeeId,
        date: day.date,
        data: { time, reason: reason.trim() },
      })
      toast.success(t('hrClockOut.saved', { name: day.employeeName }))
      onClose()
      await invalidateAttendance(queryClient)
    } catch (error) {
      const fields = problemFieldErrors(error)
      const mapped: Errors = {
        time: fields.time && fieldErrorMessage(tc, fields.time),
        reason: fields.reason && fieldErrorMessage(tc, fields.reason),
      }
      if (mapped.time || mapped.reason) setErrors(mapped)
      else toast.error(problemMessage(tc, error))
    }
  }

  return (
    <ResponsiveDialog
      open={day !== undefined}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={t('hrClockOut.title')}
      description={
        day &&
        (day.firstInAt
          ? t('hrClockOut.description', {
              name: day.employeeName,
              date: formatLongDay(day.date, language),
              time: formatTime(day.firstInAt, language, day.timezone),
            })
          : t('hrClockOut.descriptionNoTime', {
              name: day.employeeName,
              date: formatLongDay(day.date, language),
            }))
      }
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose}>
            {tc('actions.cancel')}
          </Button>
          <Button type="submit" form={formId} disabled={record.isPending}>
            {record.isPending ? tc('actions.saving') : tc('actions.save')}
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
        {day?.pendingCorrection && (
          <p className="flex items-start gap-2 rounded-lg bg-warning/12 px-3 py-2.5 text-sm font-medium text-warning">
            <ClockAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {t('hrClockOut.pendingCorrection')}
          </p>
        )}
        <FormField
          label={t('hrClockOut.time')}
          description={t('hrClockOut.timeHint')}
          error={errors.time}
          required
        >
          <Input
            type="time"
            className="tabular-nums sm:max-w-40"
            value={time}
            onChange={(event) => {
              setTime(event.target.value)
              if (errors.time) setErrors((previous) => ({ ...previous, time: undefined }))
            }}
          />
        </FormField>
        <FormField
          label={t('hrClockOut.reason')}
          description={t('hrClockOut.reasonHint', {
            count: reason.length,
            max: HR_REASON_MAX_LENGTH,
            min: HR_REASON_MIN_LENGTH,
          })}
          error={errors.reason}
          required
        >
          <Textarea
            rows={3}
            maxLength={HR_REASON_MAX_LENGTH}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value)
              if (errors.reason) setErrors((previous) => ({ ...previous, reason: undefined }))
            }}
          />
        </FormField>
      </form>
    </ResponsiveDialog>
  )
}
