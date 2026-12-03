import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { applyFieldErrors } from '@/api/field-errors'
import {
  getListHolidaysQueryKey,
  useCreateHolidays,
  useUpdateHoliday,
} from '@/api/generated/endpoints/attendance/attendance'
import {
  getListGroupHolidaysQueryKey,
  useCreateGroupHolidays,
  useUpdateGroupHoliday,
} from '@/api/generated/endpoints/group/group'
import { GroupHolidayType, type HolidayType } from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { FormDialog } from '@/components/form-dialog'
import { FormField } from '@/components/form-field'
import { SegmentedControl } from '@/components/segmented-control'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { isDay } from '@/modules/people/dates'
import { formatLongDay, rangeLength } from '../dates'
import { duplicateDates } from './holiday-parts'

const FORM_ID = 'holiday-form'
/** The longest range one request takes (ATT-01). */
export const MAX_RANGE_DAYS = 31

/** A holiday being edited: only its own fields, from either calendar. */
export interface EditableHoliday {
  id: string
  name: string
  date: string
  type: HolidayType
}

interface HolidayFormDialogProps {
  /** `group`: the national calendar (with a type). `company`: the company's own holidays. */
  scope: 'group' | 'company'
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Edit this holiday (one date); add new ones (a date or a range) when missing. */
  holiday?: EditableHoliday
}

type Mode = 'single' | 'range'

/**
 * Add or edit a holiday (ATT-01). New holidays take one date or a range of up to 31 days, which
 * the API stores as one row per date. A full-screen form on phones and a dialog from 768 px.
 */
export function HolidayFormDialog({ scope, open, onOpenChange, holiday }: HolidayFormDialogProps) {
  const { t, i18n } = useTranslation('attendance')
  const { t: tc } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'id'
  const queryClient = useQueryClient()
  const createCompany = useCreateHolidays()
  const updateCompany = useUpdateHoliday()
  const createGroup = useCreateGroupHolidays()
  const updateGroup = useUpdateGroupHoliday()
  const editing = holiday !== undefined

  const schema = useMemo(() => {
    const day = z.string().refine(isDay, { error: t('holidays.form.dateRequired') })
    return z
      .object({
        name: z
          .string()
          .trim()
          .min(2, { error: t('holidays.form.nameLength') })
          .max(100, { error: t('holidays.form.nameLength') }),
        type: z.enum(GroupHolidayType),
        mode: z.enum(['single', 'range']),
        startDate: day,
        endDate: z.string(),
      })
      .superRefine((values, context) => {
        if (values.mode !== 'range') return
        if (!isDay(values.endDate)) {
          context.addIssue({
            code: 'custom',
            path: ['endDate'],
            message: t('holidays.form.dateRequired'),
          })
        } else if (values.endDate <= values.startDate) {
          context.addIssue({
            code: 'custom',
            path: ['endDate'],
            message: t('holidays.form.endBeforeStart'),
          })
        } else if (rangeLength(values.startDate, values.endDate) > MAX_RANGE_DAYS) {
          context.addIssue({
            code: 'custom',
            path: ['endDate'],
            message: tc('errors.HOLIDAY_RANGE_TOO_LONG'),
          })
        }
      })
  }, [t, tc])

  const defaults = useMemo(
    () => ({
      name: holiday?.name ?? '',
      type: holiday && holiday.type !== 'company' ? holiday.type : ('national' as GroupHolidayType),
      mode: 'single' as Mode,
      startDate: holiday?.date ?? '',
      endDate: '',
    }),
    [holiday],
  )
  const {
    control,
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting, dirtyFields },
  } = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: defaults,
  })

  useEffect(() => {
    if (open) reset(defaults)
  }, [open, defaults, reset])

  const [mode, startDate, endDate] = useWatch({ control, name: ['mode', 'startDate', 'endDate'] })
  const days =
    mode === 'range' && isDay(startDate) && isDay(endDate) && endDate > startDate
      ? rangeLength(startDate, endDate)
      : undefined

  const onSubmit = handleSubmit(async (values) => {
    const range = values.mode === 'range' ? values.endDate : undefined
    try {
      if (holiday) {
        const changes = {
          ...(dirtyFields.name && { name: values.name }),
          ...(dirtyFields.startDate && { date: values.startDate }),
        }
        if (scope === 'group') {
          await updateGroup.mutateAsync({
            id: holiday.id,
            data: { ...changes, ...(dirtyFields.type && { type: values.type }) },
          })
        } else {
          await updateCompany.mutateAsync({ id: holiday.id, data: changes })
        }
        toast.success(t('holidays.form.saved', { name: values.name }))
      } else {
        const created =
          scope === 'group'
            ? await createGroup.mutateAsync({
                data: {
                  name: values.name,
                  type: values.type,
                  startDate: values.startDate,
                  ...(range && { endDate: range }),
                },
              })
            : await createCompany.mutateAsync({
                data: {
                  name: values.name,
                  startDate: values.startDate,
                  ...(range && { endDate: range }),
                },
              })
        // Indonesian has no singular plural form: one date and a range read differently.
        toast.success(
          created.data.length === 1
            ? t('holidays.form.created', { name: values.name })
            : t('holidays.form.createdRange', { name: values.name, count: created.data.length }),
        )
      }
      await queryClient.invalidateQueries({
        queryKey: scope === 'group' ? getListGroupHolidaysQueryKey() : getListHolidaysQueryKey(),
      })
      onOpenChange(false)
    } catch (error) {
      if (isApiProblem(error) && error.code === 'HOLIDAY_DUPLICATE') {
        const dates = duplicateDates(error).map((date) => formatLongDay(date, language))
        setError('name', {
          message:
            dates.length > 0
              ? t('holidays.form.duplicate', { dates: dates.join(', ') })
              : tc('errors.HOLIDAY_DUPLICATE'),
        })
        return
      }
      const fields = ['name', 'type', 'startDate', 'endDate'] as const
      const applied = applyFieldErrors(tc, error, fields, setError)
      // An edit sends `date`: its errors belong under the date field.
      const onDate = applyFieldErrors(tc, error, ['date'] as const, (_field, message) =>
        setError('startDate', message),
      )
      if (!applied && !onDate) toast.error(problemMessage(tc, error))
    }
  })

  const title = editing
    ? t('holidays.form.editTitle', { name: holiday.name })
    : scope === 'group'
      ? t('holidays.form.createGroupTitle')
      : t('holidays.form.createCompanyTitle')

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {tc('actions.cancel')}
          </Button>
          <Button type="submit" form={FORM_ID} disabled={isSubmitting}>
            {isSubmitting ? tc('actions.saving') : tc('actions.save')}
          </Button>
        </>
      }
    >
      <form id={FORM_ID} noValidate onSubmit={onSubmit} className="grid gap-5">
        <FormField
          label={t('holidays.form.name')}
          description={t(
            scope === 'group' ? 'holidays.form.nameHintGroup' : 'holidays.form.nameHint',
          )}
          error={errors.name?.message}
          required
        >
          <Input autoComplete="off" maxLength={100} {...register('name')} />
        </FormField>
        {scope === 'group' && (
          <Controller
            control={control}
            name="type"
            render={({ field }) => (
              <SegmentedControl
                label={t('holidays.form.type')}
                value={field.value}
                onValueChange={field.onChange}
                options={Object.values(GroupHolidayType).map((type) => ({
                  value: type,
                  label: t(`holidays.types.${type}`),
                }))}
              />
            )}
          />
        )}
        {!editing && (
          <Controller
            control={control}
            name="mode"
            render={({ field }) => (
              <SegmentedControl
                label={t('holidays.form.mode')}
                value={field.value}
                onValueChange={field.onChange}
                options={[
                  { value: 'single', label: t('holidays.form.single') },
                  { value: 'range', label: t('holidays.form.range') },
                ]}
              />
            )}
          />
        )}
        <div className="grid gap-5 sm:grid-cols-2 sm:gap-3">
          <FormField
            label={mode === 'range' ? t('holidays.form.startDate') : t('holidays.form.date')}
            error={errors.startDate?.message}
            required
          >
            <Input type="date" min="2000-01-01" max="2100-12-31" {...register('startDate')} />
          </FormField>
          {mode === 'range' && (
            <FormField
              label={t('holidays.form.endDate')}
              description={
                days === undefined
                  ? t('holidays.form.rangeHint', { max: MAX_RANGE_DAYS })
                  : t('holidays.form.rangeDays', { count: days })
              }
              error={errors.endDate?.message}
              required
            >
              <Input
                type="date"
                min={isDay(startDate) ? startDate : '2000-01-01'}
                max="2100-12-31"
                {...register('endDate')}
              />
            </FormField>
          )}
        </div>
      </form>
    </FormDialog>
  )
}
