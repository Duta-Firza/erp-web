import { UsersIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { fieldErrorMessage, problemFieldErrors } from '@/api/field-errors'
import { useRecomputeAttendanceDays } from '@/api/generated/endpoints/attendance/attendance'
import { problemMessage } from '@/api/problem-message'
import { FormField } from '@/components/form-field'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { SegmentedControl } from '@/components/segmented-control'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatDay, isDay } from '@/modules/people/dates'
import { EmployeeSelectDialog, type PickedEmployee } from '@/modules/people/employee-picker'
import { rangeLength } from '../dates'

/** The longest range one recomputation takes (ATT-07). */
export const MAX_RECOMPUTE_DAYS = 93

interface RecomputeSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Today in the company timezone (`YYYY-MM-DD`). */
  today: string
}

type Who = 'all' | 'some'
interface Errors {
  from?: string
  to?: string
  employees?: string
}

/**
 * "Hitung ulang absensi" (ATT-07): recompute the attendance days of everyone, or of chosen
 * employees, over up to 93 days, in the background. A bottom sheet on phones, a dialog from 768 px.
 */
export function RecomputeSheet({ open, onOpenChange, today }: RecomputeSheetProps) {
  const { t, i18n } = useTranslation('attendance')
  const { t: tc } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'id'
  const formId = useId()
  const recompute = useRecomputeAttendanceDays()
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`)
  const [to, setTo] = useState(today)
  const [who, setWho] = useState<Who>('all')
  const [employees, setEmployees] = useState<PickedEmployee[]>([])
  const [picking, setPicking] = useState(false)
  const [errors, setErrors] = useState<Errors>({})

  useEffect(() => {
    if (open) {
      setFrom(`${today.slice(0, 7)}-01`)
      setTo(today)
      setWho('all')
      setEmployees([])
      setErrors({})
    }
  }, [open, today])

  const validate = (): Errors => {
    const next: Errors = {}
    if (!isDay(from)) next.from = t('recompute.dateRequired')
    if (!isDay(to)) next.to = t('recompute.dateRequired')
    else if (isDay(from) && to < from) next.to = tc('errors.DATE_RANGE_INVALID')
    else if (isDay(from) && rangeLength(from, to) > MAX_RECOMPUTE_DAYS) {
      next.to = t('recompute.rangeTooLong', { max: MAX_RECOMPUTE_DAYS })
    }
    if (who === 'some' && employees.length === 0) next.employees = t('recompute.chooseEmployees')
    return next
  }

  const submit = async () => {
    const next = validate()
    setErrors(next)
    if (next.from || next.to || next.employees) return
    try {
      const accepted = await recompute.mutateAsync({
        data: {
          from,
          to,
          ...(who === 'some' && { employeeIds: employees.map((employee) => employee.id) }),
        },
      })
      toast.success(
        t('recompute.started', {
          count: accepted.employeeCount,
          from: formatDay(accepted.from, language),
          to: formatDay(accepted.to, language),
        }),
      )
      onOpenChange(false)
    } catch (error) {
      const fields = problemFieldErrors(error)
      const mapped: Errors = {
        from: fields.from && fieldErrorMessage(tc, fields.from),
        to: fields.to && fieldErrorMessage(tc, fields.to),
        employees: fields.employeeIds && fieldErrorMessage(tc, fields.employeeIds),
      }
      if (mapped.from || mapped.to || mapped.employees) setErrors(mapped)
      else toast.error(problemMessage(tc, error))
    }
  }

  const days = isDay(from) && isDay(to) && to >= from ? rangeLength(from, to) : undefined

  return (
    <>
      <ResponsiveDialog
        open={open && !picking}
        onOpenChange={onOpenChange}
        title={t('recompute.title')}
        description={t('recompute.description')}
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {tc('actions.cancel')}
            </Button>
            <Button type="submit" form={formId} disabled={recompute.isPending}>
              {t('recompute.submit')}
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
          <div className="grid gap-5 sm:grid-cols-2 sm:gap-3">
            <FormField label={t('recompute.from')} error={errors.from} required>
              <Input
                type="date"
                max={today}
                value={from}
                onChange={(event) => setFrom(event.target.value)}
              />
            </FormField>
            <FormField
              label={t('recompute.to')}
              description={
                days === undefined
                  ? t('recompute.rangeHint', { max: MAX_RECOMPUTE_DAYS })
                  : t('recompute.rangeDays', { count: days, max: MAX_RECOMPUTE_DAYS })
              }
              error={errors.to}
              required
            >
              <Input
                type="date"
                max={today}
                value={to}
                onChange={(event) => setTo(event.target.value)}
              />
            </FormField>
          </div>
          <SegmentedControl
            label={t('recompute.who')}
            value={who}
            onValueChange={setWho}
            options={[
              { value: 'all', label: t('recompute.everyone') },
              { value: 'some', label: t('recompute.someone') },
            ]}
          />
          {who === 'some' && (
            <div className="grid gap-2">
              <p className="text-sm" aria-live="polite">
                {employees.length === 0
                  ? t('recompute.noneChosen')
                  : t('recompute.chosen', {
                      count: employees.length,
                      names: employees
                        .slice(0, 3)
                        .map((employee) => employee.fullName)
                        .join(', '),
                    })}
              </p>
              {errors.employees && (
                <p className="text-sm font-medium text-destructive">{errors.employees}</p>
              )}
              <Button
                type="button"
                variant="outline"
                className="sm:justify-self-start"
                onClick={() => setPicking(true)}
              >
                <UsersIcon aria-hidden="true" />
                {employees.length === 0 ? t('recompute.pick') : t('recompute.repick')}
              </Button>
            </div>
          )}
        </form>
      </ResponsiveDialog>
      <EmployeeSelectDialog
        open={open && picking}
        onOpenChange={(next) => {
          if (!next) setPicking(false)
        }}
        title={t('recompute.pickTitle')}
        max={200}
        confirmLabel={t('recompute.pickConfirm')}
        onConfirm={(picked) => {
          setEmployees(picked)
          setErrors((previous) => ({ ...previous, employees: undefined }))
          setPicking(false)
        }}
      />
    </>
  )
}
