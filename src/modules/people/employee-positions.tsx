import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { BriefcaseIcon, PlusIcon } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { applyFieldErrors } from '@/api/field-errors'
import {
  getGetEmployeeQueryKey,
  getListEmployeesQueryKey,
  useAddEmployeePosition,
  useEndEmployeePosition,
} from '@/api/generated/endpoints/employees/employees'
import { useListPositions } from '@/api/generated/endpoints/positions/positions'
import type { Employee, EmployeePosition } from '@/api/generated/model'
import { problemMessage } from '@/api/problem-message'
import { EmptyState } from '@/components/empty-state'
import { FormField } from '@/components/form-field'
import { List, ListItem } from '@/components/list'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { formatDay, isDay, todayIn, useCompanyTimezone } from './dates'

interface EmployeePositionsProps {
  employee: Employee
  /** Adding and ending positions (an active employee and `people.employee.manage`). */
  canManage: boolean
}

/** The employee's active positions (primary first) and their history. */
export function EmployeePositions({ employee, canManage }: EmployeePositionsProps) {
  const { t, i18n } = useTranslation('people')
  const language = i18n.resolvedLanguage ?? 'id'
  const [adding, setAdding] = useState(false)
  const [ending, setEnding] = useState<EmployeePosition>()
  const active = employee.positions.filter((position) => position.active)
  const history = employee.positions.filter((position) => !position.active)

  return (
    <div className="grid max-w-3xl gap-6">
      <section className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">{t('positions.active')}</h2>
          {canManage && (
            <Button type="button" variant="outline" onClick={() => setAdding(true)}>
              <PlusIcon aria-hidden="true" />
              {t('positions.add')}
            </Button>
          )}
        </div>
        {active.length === 0 ? (
          <EmptyState icon={BriefcaseIcon} title={t('positions.none')} className="py-8" />
        ) : (
          <ul className="divide-y overflow-hidden rounded-xl border bg-card">
            {active.map((held) => (
              <li key={held.id} className="flex min-w-0 flex-wrap items-center gap-3 px-4 py-3">
                <div className="grid min-w-0 flex-1 gap-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    <span className="min-w-0 break-words">{held.position.title}</span>
                    <StatusBadge status={held.isPrimary ? 'info' : 'neutral'}>
                      {held.isPrimary ? t('positions.primary') : t('positions.concurrent')}
                    </StatusBadge>
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {held.position.code} ·{' '}
                    {held.endDate
                      ? t('positions.period', {
                          from: formatDay(held.startDate, language),
                          to: formatDay(held.endDate, language),
                        })
                      : t('positions.since', { date: formatDay(held.startDate, language) })}
                  </p>
                </div>
                {canManage && !held.endDate && (
                  <Button
                    type="button"
                    variant="ghost"
                    aria-label={t('positions.endLabel', { position: held.position.title })}
                    onClick={() => setEnding(held)}
                  >
                    {t('positions.end')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="grid gap-3">
        <h2 className="text-base font-semibold">{t('positions.history')}</h2>
        {history.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('positions.noHistory')}</p>
        ) : (
          <List aria-label={t('positions.history')}>
            {history.map((held) => (
              <ListItem
                key={held.id}
                leading={<BriefcaseIcon />}
                title={held.position.title}
                description={t('positions.period', {
                  from: formatDay(held.startDate, language),
                  to: held.endDate ? formatDay(held.endDate, language) : '—',
                })}
                trailing={
                  held.isPrimary ? (
                    <StatusBadge status="neutral">{t('positions.primary')}</StatusBadge>
                  ) : undefined
                }
              />
            ))}
          </List>
        )}
      </section>

      {canManage && (
        <>
          <AddPositionDialog open={adding} onOpenChange={setAdding} employee={employee} />
          <EndPositionDialog
            held={ending}
            onClose={() => setEnding(undefined)}
            employee={employee}
          />
        </>
      )}
    </div>
  )
}

function useRefreshEmployee() {
  const queryClient = useQueryClient()
  return (employee: Employee) => {
    queryClient.setQueryData(getGetEmployeeQueryKey(employee.id), employee)
    return queryClient.invalidateQueries({ queryKey: getListEmployeesQueryKey() })
  }
}

function AddPositionDialog({
  open,
  onOpenChange,
  employee,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  employee: Employee
}) {
  const { t } = useTranslation('people')
  const { t: tc } = useTranslation()
  const timezone = useCompanyTimezone()
  const add = useAddEmployeePosition()
  const refresh = useRefreshEmployee()
  const positions = useListPositions({ limit: 100 }, { query: { enabled: open } })
  const held = new Set(
    employee.positions.filter((position) => position.active).map((position) => position.positionId),
  )
  const options = (positions.data?.data ?? []).filter((position) => !held.has(position.id))
  const hasPrimary = employee.positions.some((position) => position.active && position.isPrimary)

  const schema = useMemo(
    () =>
      z.object({
        positionId: z.string().min(1, { error: t('form.required') }),
        isPrimary: z.boolean(),
        startDate: z.string().refine(isDay, { error: t('form.dateInvalid') }),
      }),
    [t],
  )
  const defaults = useMemo(
    () => ({ positionId: '', isPrimary: !hasPrimary, startDate: todayIn(timezone) }),
    [hasPrimary, timezone],
  )
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: defaults,
  })
  useEffect(() => {
    if (open) reset(defaults)
  }, [open, defaults, reset])

  const onSubmit = handleSubmit(async (values) => {
    try {
      const updated = await add.mutateAsync({ id: employee.id, data: values })
      const title = options.find((position) => position.id === values.positionId)?.title ?? ''
      toast.success(t('positions.added', { position: title }))
      await refresh(updated)
      onOpenChange(false)
    } catch (error) {
      const fields = ['positionId', 'isPrimary', 'startDate'] as const
      if (!applyFieldErrors(tc, error, fields, setError)) {
        // Conflicts (PRIMARY_POSITION_EXISTS, POSITION_ALREADY_HELD) belong to the choice itself.
        setError('positionId', { message: problemMessage(tc, error) })
      }
    }
  })

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('positions.addTitle', { name: employee.person.fullName })}
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {tc('actions.cancel')}
          </Button>
          <Button type="submit" form="add-position-form" disabled={isSubmitting}>
            {isSubmitting ? tc('actions.saving') : tc('actions.save')}
          </Button>
        </>
      }
    >
      <form id="add-position-form" noValidate onSubmit={onSubmit} className="grid gap-5">
        <FormField label={t('positions.position')} error={errors.positionId?.message} required>
          <NativeSelect {...register('positionId')}>
            <NativeSelectOption value="">{t('form.choosePosition')}</NativeSelectOption>
            {options.map((position) => (
              <NativeSelectOption key={position.id} value={position.id}>
                {`${position.title} (${position.code})`}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FormField>
        <FormField label={t('positions.startDate')} error={errors.startDate?.message} required>
          <Input type="date" {...register('startDate')} />
        </FormField>
        <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 size-5 accent-primary"
            {...register('isPrimary')}
          />
          <span className="grid gap-1">
            <span className="font-medium">{t('positions.isPrimary')}</span>
            <span className="text-muted-foreground">{t('positions.isPrimaryHint')}</span>
          </span>
        </label>
      </form>
    </ResponsiveDialog>
  )
}

function EndPositionDialog({
  held,
  onClose,
  employee,
}: {
  held: EmployeePosition | undefined
  onClose: () => void
  employee: Employee
}) {
  const { t } = useTranslation('people')
  const { t: tc } = useTranslation()
  const timezone = useCompanyTimezone()
  const end = useEndEmployeePosition()
  const refresh = useRefreshEmployee()
  const schema = useMemo(
    () =>
      z.object({
        endDate: z
          .string()
          .refine(isDay, { error: t('form.dateInvalid') })
          .refine((value) => !held || value >= held.startDate, {
            error: tc('errors.POSITION_END_DATE_INVALID'),
          }),
      }),
    [t, tc, held],
  )
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { endDate: todayIn(timezone) },
  })
  useEffect(() => {
    if (held) reset({ endDate: todayIn(timezone) })
  }, [held, timezone, reset])

  const onSubmit = handleSubmit(async (values) => {
    if (!held) return
    try {
      const updated = await end.mutateAsync({
        id: employee.id,
        employeePositionId: held.id,
        data: values,
      })
      toast.success(t('positions.ended', { position: held.position.title }))
      await refresh(updated)
      onClose()
    } catch (error) {
      if (!applyFieldErrors(tc, error, ['endDate'] as const, setError)) {
        toast.error(problemMessage(tc, error))
      }
    }
  })

  return (
    <ResponsiveDialog
      open={held !== undefined}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={t('positions.endTitle', { position: held?.position.title ?? '' })}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose}>
            {tc('actions.cancel')}
          </Button>
          <Button
            type="submit"
            form="end-position-form"
            variant="destructive"
            disabled={isSubmitting}
          >
            {t('positions.end')}
          </Button>
        </>
      }
    >
      <form id="end-position-form" noValidate onSubmit={onSubmit} className="grid gap-5">
        <FormField
          label={t('positions.endDate')}
          description={t('positions.endDateHint')}
          error={errors.endDate?.message}
          required
        >
          <Input type="date" min={held?.startDate} {...register('endDate')} />
        </FormField>
      </form>
    </ResponsiveDialog>
  )
}
