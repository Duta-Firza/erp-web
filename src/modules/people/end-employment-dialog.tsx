import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { UsersIcon } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { applyFieldErrors } from '@/api/field-errors'
import {
  getGetEmployeeQueryKey,
  getListEmployeesQueryKey,
  useEndEmployment,
} from '@/api/generated/endpoints/employees/employees'
import { getGetMeQueryKey } from '@/api/generated/endpoints/me/me'
import { type Employee, EmploymentEndReason } from '@/api/generated/model'
import { isApiProblem, problemNumber } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { FormField } from '@/components/form-field'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { formatDay, isDay, todayIn, useCompanyTimezone } from './dates'
import { EmployeePickerField, type PickedEmployee } from './employee-picker'

interface EndEmploymentDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  employee: Employee
}

/**
 * Ends an employment (PPL-01) with the last working day and a reason. When the API answers
 * EMPLOYEE_HAS_REPORTS, a second step asks for a new manager for the direct reports
 * (`reassignReportsTo`). A bottom sheet on mobile, a dialog from 768px.
 */
export function EndEmploymentDialog({ open, onOpenChange, employee }: EndEmploymentDialogProps) {
  const { t, i18n } = useTranslation('people')
  const { t: tc } = useTranslation()
  const queryClient = useQueryClient()
  const timezone = useCompanyTimezone()
  const end = useEndEmployment()
  const [reports, setReports] = useState<number>()
  const name = employee.person.fullName

  const schema = useMemo(
    () =>
      z
        .object({
          endDate: z
            .string()
            .refine(isDay, { error: t('form.dateInvalid') })
            .refine((value) => value >= employee.joinDate, {
              error: tc('errors.EMPLOYEE_END_DATE_INVALID'),
            }),
          endReason: z.union([z.literal(''), z.enum(EmploymentEndReason)]),
          newManager: z.custom<PickedEmployee | null>().optional(),
        })
        .refine((values) => values.endReason !== '', {
          error: t('form.required'),
          path: ['endReason'],
        })
        .refine((values) => reports === undefined || values.newManager != null, {
          error: t('end.newManagerRequired'),
          path: ['newManager'],
        }),
    [t, tc, employee.joinDate, reports],
  )
  const {
    control,
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { endDate: todayIn(timezone), endReason: '', newManager: null },
  })
  useEffect(() => {
    if (open) {
      reset({ endDate: todayIn(timezone), endReason: '', newManager: null })
      setReports(undefined)
    }
  }, [open, timezone, reset])

  const onSubmit = handleSubmit(async (values) => {
    if (values.endReason === '') return
    try {
      const updated = await end.mutateAsync({
        id: employee.id,
        data: {
          endDate: values.endDate,
          endReason: values.endReason,
          ...(values.newManager && { reassignReportsTo: values.newManager.id }),
        },
      })
      queryClient.setQueryData(getGetEmployeeQueryKey(employee.id), updated)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getListEmployeesQueryKey() }),
        // Membership may change (the person may lose this company).
        queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() }),
      ])
      toast.success(
        updated.status === 'ended'
          ? t('end.done', { name })
          : t('end.scheduled', {
              name,
              date: formatDay(values.endDate, i18n.resolvedLanguage ?? 'id'),
            }),
      )
      onOpenChange(false)
    } catch (error) {
      if (isApiProblem(error) && error.code === 'EMPLOYEE_HAS_REPORTS') {
        setReports(problemNumber(error, 'activeReports'))
        return
      }
      const mapped = applyFieldErrors(
        tc,
        error,
        ['endDate', 'endReason', 'reassignReportsTo'] as const,
        (field, problem) => setError(field === 'reassignReportsTo' ? 'newManager' : field, problem),
      )
      if (!mapped) toast.error(problemMessage(tc, error))
    }
  })

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('end.title', { name })}
      description={t('end.description')}
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {tc('actions.cancel')}
          </Button>
          <Button
            type="submit"
            form="end-employment-form"
            variant="destructive"
            disabled={isSubmitting}
          >
            {t('end.confirm')}
          </Button>
        </>
      }
    >
      <form id="end-employment-form" noValidate onSubmit={onSubmit} className="grid gap-5">
        <FormField
          label={t('end.endDate')}
          description={t('end.endDateHint')}
          error={errors.endDate?.message}
          required
        >
          <Input type="date" min={employee.joinDate} {...register('endDate')} />
        </FormField>
        <FormField label={t('end.reason')} error={errors.endReason?.message} required>
          <NativeSelect {...register('endReason')}>
            <NativeSelectOption value="" disabled>
              {t('end.chooseReason')}
            </NativeSelectOption>
            {Object.values(EmploymentEndReason).map((reason) => (
              <NativeSelectOption key={reason} value={reason}>
                {t(`endReason.${reason}`)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FormField>
        {reports !== undefined && (
          <div className="grid gap-4 rounded-lg border border-warning/40 bg-warning/12 p-3">
            <p role="alert" className="flex items-start gap-2 text-sm font-medium text-warning">
              <UsersIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>
                {t('end.reportsTitle', { name, count: reports })} {t('end.reportsHint')}
              </span>
            </p>
            <Controller
              control={control}
              name="newManager"
              render={({ field }) => (
                <EmployeePickerField
                  label={t('end.newManager')}
                  error={errors.newManager?.message}
                  value={field.value ?? null}
                  onChange={field.onChange}
                  excludeIds={[employee.id]}
                  excludeReportsOf={employee.id}
                  searchDescription={t('end.newManagerSearchHint', { name })}
                  required
                />
              )}
            />
          </div>
        )}
      </form>
    </ResponsiveDialog>
  )
}
