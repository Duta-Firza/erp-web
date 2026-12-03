import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { CopyIcon } from 'lucide-react'
import { useEffect, useId, useMemo } from 'react'
import {
  type Control,
  Controller,
  type FieldErrors,
  type UseFormRegister,
  useForm,
  useWatch,
} from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { applyFieldErrors, fieldErrorMessage, problemFieldErrors } from '@/api/field-errors'
import {
  getGetWorkScheduleQueryKey,
  getListWorkSchedulesQueryKey,
  useCreateWorkSchedule,
  useUpdateWorkSchedule,
} from '@/api/generated/endpoints/attendance/attendance'
import { getGetCompanySettingsQueryKey } from '@/api/generated/endpoints/company/company'
import {
  type ScheduleDay,
  type ScheduleDayInput,
  ScheduleType,
  type ScheduleWeekInput,
  type UpdateWorkScheduleRequest,
  type WorkSchedule,
} from '@/api/generated/model'
import { problemMessage } from '@/api/problem-message'
import { FormDialog } from '@/components/form-dialog'
import { FormField } from '@/components/form-field'
import { SegmentedControl } from '@/components/segmented-control'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { isoWeekdays } from '@/components/weekday-picker'
import { parseDecimal } from '@/modules/org/locations/coordinates'
import { shortTime } from '../dates'
import { weekKey } from './schedule-format'

const FORM_ID = 'work-schedule-form'
const CODE_PATTERN = /^[A-Z0-9-]{1,20}$/
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/

interface DayValues {
  working: boolean
  start: string
  end: string
  /** Flexible days: required hours, "8" or "7,5". */
  hours: string
  latestStart: string
}

const OFF_DAY: DayValues = { working: false, start: '', end: '', hours: '', latestStart: '' }
const DEFAULT_DAY: DayValues = {
  working: true,
  start: '08:00',
  end: '17:00',
  hours: '8',
  latestStart: '',
}

function minutesOf(time: string): number {
  const [hours, minutes] = time.split(':').map(Number)
  return (hours ?? 0) * 60 + (minutes ?? 0)
}

/** Whole minutes from hours typed as "8" or "7,5"; NaN when not a number. */
function requiredMinutesOf(hours: string): number {
  return Math.round(parseDecimal(hours) * 60)
}

function hoursText(minutes: number | null, language: string): string {
  if (minutes === null) return ''
  return new Intl.NumberFormat(language === 'en' ? 'en-GB' : 'id-ID', {
    maximumFractionDigits: 2,
    useGrouping: false,
  }).format(minutes / 60)
}

function dayValuesOf(day: ScheduleDay, language: string): DayValues {
  if (!day.working) return { ...OFF_DAY, start: '08:00', end: '17:00', hours: '8' }
  return {
    working: true,
    start: day.start ? shortTime(day.start) : '08:00',
    end: day.end ? shortTime(day.end) : '17:00',
    hours: day.requiredMinutes === null ? '8' : hoursText(day.requiredMinutes, language),
    latestStart: day.latestStart ? shortTime(day.latestStart) : '',
  }
}

/** The form's fields as typed (numbers are text until they are validated). */
interface FormInput {
  name: string
  code: string
  type: ScheduleType
  days: DayValues[]
  breakMinutes: string
  lateGraceMinutes: string
  earlyOutGraceMinutes: string
}

type FormOutput = Omit<FormInput, 'breakMinutes' | 'lateGraceMinutes' | 'earlyOutGraceMinutes'> & {
  breakMinutes: number
  lateGraceMinutes: number
  earlyOutGraceMinutes: number
}

function valuesOf(schedule: WorkSchedule | undefined, language: string): FormInput {
  return {
    name: schedule?.name ?? '',
    code: schedule?.code ?? '',
    type: schedule?.type ?? 'fixed',
    days: isoWeekdays.map((day) =>
      schedule
        ? dayValuesOf(schedule.days[weekKey(day)], language)
        : day <= 5
          ? { ...DEFAULT_DAY }
          : { ...OFF_DAY, start: '08:00', end: '17:00', hours: '8' },
    ),
    breakMinutes: String(schedule?.breakMinutes ?? 60),
    lateGraceMinutes: String(schedule?.lateGraceMinutes ?? 0),
    earlyOutGraceMinutes: String(schedule?.earlyOutGraceMinutes ?? 0),
  }
}

function dayInput(type: ScheduleType, day: DayValues): ScheduleDayInput {
  if (!day.working) return { working: false }
  return type === 'fixed'
    ? { working: true, start: day.start, end: day.end }
    : {
        working: true,
        requiredMinutes: requiredMinutesOf(day.hours),
        latestStart: day.latestStart === '' ? null : day.latestStart,
      }
}

function weekInput(type: ScheduleType, days: readonly DayValues[]): ScheduleWeekInput {
  const at = (index: number) => dayInput(type, days[index] ?? OFF_DAY)
  return { 1: at(0), 2: at(1), 3: at(2), 4: at(3), 5: at(4), 6: at(5), 7: at(6) }
}

interface ScheduleFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Edit this schedule; create a new one when missing. */
  schedule?: WorkSchedule
  /** After a create, with the new schedule (to open it). */
  onCreated?: (schedule: WorkSchedule) => void
}

/**
 * Create or edit a work schedule (ATT-02): name, code, type, one row per weekday (a switch and
 * the times or the required hours), the break and the grace periods. A full-screen form on
 * phones, a dialog on tablets and a side panel on desktop.
 */
export function ScheduleFormDialog({
  open,
  onOpenChange,
  schedule,
  onCreated,
}: ScheduleFormDialogProps) {
  const { t, i18n } = useTranslation('attendance')
  const { t: tc } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'id'
  const queryClient = useQueryClient()
  const create = useCreateWorkSchedule()
  const update = useUpdateWorkSchedule()

  const schema = useMemo(() => {
    const minutes = (max: number) =>
      z
        .string()
        .transform((value) => Number(value.trim() === '' ? Number.NaN : value))
        .refine((value) => Number.isInteger(value) && value >= 0 && value <= max, {
          error: t('schedules.form.minutesRange', { max }),
        })
    const day = z.object({
      working: z.boolean(),
      start: z.string(),
      end: z.string(),
      hours: z.string(),
      latestStart: z.string(),
    })
    return z
      .object({
        name: z
          .string()
          .trim()
          .min(2, { error: t('schedules.form.nameLength') })
          .max(80, { error: t('schedules.form.nameLength') }),
        code: z
          .string()
          .trim()
          .min(1, { error: t('schedules.form.codeInvalid') })
          .transform((value) => value.toUpperCase())
          .pipe(z.string().regex(CODE_PATTERN, { error: t('schedules.form.codeInvalid') })),
        type: z.enum(ScheduleType),
        days: z.array(day).length(7),
        breakMinutes: minutes(240),
        lateGraceMinutes: minutes(120),
        earlyOutGraceMinutes: minutes(120),
      })
      .superRefine((values, context) => {
        values.days.forEach((entry, index) => {
          if (!entry.working) return
          if (values.type === 'fixed') {
            if (!TIME_PATTERN.test(entry.start) || !TIME_PATTERN.test(entry.end)) {
              context.addIssue({
                code: 'custom',
                path: ['days', index, 'start'],
                message: t('schedules.form.timesRequired'),
              })
            } else if (minutesOf(entry.end) <= minutesOf(entry.start)) {
              context.addIssue({
                code: 'custom',
                path: ['days', index, 'end'],
                message: tc('errors.SCHEDULE_TIME_INVALID'),
              })
            }
          } else {
            const required = requiredMinutesOf(entry.hours)
            if (!Number.isFinite(required) || required < 60 || required > 960) {
              context.addIssue({
                code: 'custom',
                path: ['days', index, 'hours'],
                message: t('schedules.form.hoursRange'),
              })
            }
            if (entry.latestStart !== '' && !TIME_PATTERN.test(entry.latestStart)) {
              context.addIssue({
                code: 'custom',
                path: ['days', index, 'latestStart'],
                message: t('schedules.form.timeInvalid'),
              })
            }
          }
        })
        if (!values.days.some((entry) => entry.working)) {
          context.addIssue({
            code: 'custom',
            path: ['days'],
            message: tc('errors.SCHEDULE_NO_WORKING_DAY'),
          })
        }
      })
  }, [t, tc])

  const defaults = useMemo(() => valuesOf(schedule, language), [schedule, language])
  const {
    control,
    register,
    handleSubmit,
    reset,
    setError,
    getValues,
    setValue,
    formState: { errors, isSubmitting, dirtyFields },
  } = useForm<FormInput, unknown, FormOutput>({
    resolver: zodResolver(schema),
    defaultValues: defaults,
  })

  useEffect(() => {
    if (open) reset(defaults)
  }, [open, defaults, reset])

  const [type, days] = useWatch({ control, name: ['type', 'days'] })
  const firstWorking = days.findIndex((day) => day.working)

  /** Copies the first working day's times to the other working days. */
  const copyFirstDay = () => {
    const source = getValues(`days.${firstWorking}`)
    days.forEach((day, index) => {
      if (index === firstWorking || !day.working) return
      setValue(
        `days.${index}`,
        { ...source, working: true },
        { shouldDirty: true, shouldValidate: true },
      )
    })
  }

  const onSubmit = handleSubmit(async (values) => {
    const week = weekInput(values.type, values.days)
    try {
      let saved: WorkSchedule
      if (schedule) {
        const changes: UpdateWorkScheduleRequest = {}
        if (dirtyFields.name) changes.name = values.name
        if (dirtyFields.code) changes.code = values.code
        if (dirtyFields.type) changes.type = values.type
        // Changing the type revalidates the days: send them with it.
        if (dirtyFields.days || dirtyFields.type) changes.days = week
        if (dirtyFields.breakMinutes) changes.breakMinutes = values.breakMinutes
        if (dirtyFields.lateGraceMinutes) changes.lateGraceMinutes = values.lateGraceMinutes
        if (dirtyFields.earlyOutGraceMinutes) {
          changes.earlyOutGraceMinutes = values.earlyOutGraceMinutes
        }
        saved = await update.mutateAsync({ id: schedule.id, data: changes })
        toast.success(t('schedules.form.saved', { name: saved.name }))
      } else {
        saved = await create.mutateAsync({
          data: {
            name: values.name,
            code: values.code,
            type: values.type,
            days: week,
            breakMinutes: values.breakMinutes,
            lateGraceMinutes: values.lateGraceMinutes,
            earlyOutGraceMinutes: values.type === 'fixed' ? values.earlyOutGraceMinutes : 0,
          },
        })
        toast.success(t('schedules.form.created', { name: saved.name }))
      }
      queryClient.setQueryData(getGetWorkScheduleQueryKey(saved.id), saved)
      await queryClient.invalidateQueries({ queryKey: getListWorkSchedulesQueryKey() })
      // The default schedule's working days are the company work week (ORG-07).
      if (saved.isDefault) {
        void queryClient.invalidateQueries({ queryKey: getGetCompanySettingsQueryKey() })
      }
      onOpenChange(false)
      if (!schedule) onCreated?.(saved)
    } catch (error) {
      const fields = [
        'name',
        'code',
        'type',
        'breakMinutes',
        'lateGraceMinutes',
        'earlyOutGraceMinutes',
      ] as const
      let applied = applyFieldErrors(tc, error, fields, setError)
      // Day errors arrive as `days.<weekday>` or `days.<weekday>.requiredMinutes`.
      for (const [path, problem] of Object.entries(problemFieldErrors(error))) {
        const weekday = /^days\.([1-7])/.exec(path)?.[1]
        if (!weekday) continue
        const index = Number(weekday) - 1
        setError(type === 'fixed' ? `days.${index}.end` : `days.${index}.hours`, {
          message: fieldErrorMessage(tc, problem),
        })
        applied = true
      }
      if (!applied) toast.error(problemMessage(tc, error))
    }
  })

  const title = schedule
    ? t('schedules.form.editTitle', { name: schedule.name })
    : t('schedules.form.createTitle')
  const daysError = errors.days?.message ?? errors.days?.root?.message

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      layout="panel"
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
      <form id={FORM_ID} noValidate onSubmit={onSubmit} className="grid gap-6">
        <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_10rem] sm:gap-3">
          <FormField label={t('schedules.form.name')} error={errors.name?.message} required>
            <Input autoComplete="off" maxLength={80} {...register('name')} />
          </FormField>
          <FormField
            label={t('schedules.form.code')}
            description={t('schedules.form.codeHint')}
            error={errors.code?.message}
            required
          >
            <Input
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              maxLength={20}
              className="font-mono uppercase"
              {...register('code')}
            />
          </FormField>
        </div>
        <Controller
          control={control}
          name="type"
          render={({ field }) => (
            <div className="grid gap-2">
              <SegmentedControl
                label={t('schedules.form.type')}
                value={field.value}
                onValueChange={field.onChange}
                options={Object.values(ScheduleType).map((value) => ({
                  value,
                  label: t(`schedules.types.${value}`),
                }))}
              />
              <p className="text-sm text-muted-foreground">
                {t(`schedules.form.typeHint.${field.value}`)}
              </p>
            </div>
          )}
        />

        <section aria-labelledby={`${FORM_ID}-days`} className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 id={`${FORM_ID}-days`} className="text-base font-semibold">
              {t('schedules.form.days')}
            </h3>
            {firstWorking !== -1 && days.filter((day) => day.working).length > 1 && (
              <Button type="button" variant="ghost" size="sm" onClick={copyFirstDay}>
                <CopyIcon aria-hidden="true" />
                {t('schedules.form.copyFirstDay')}
              </Button>
            )}
          </div>
          {daysError && (
            <p role="alert" className="text-sm font-medium text-destructive">
              {daysError}
            </p>
          )}
          <div className="grid gap-2">
            {isoWeekdays.map((weekday, index) => (
              <DayRow
                key={weekday}
                index={index}
                weekday={weekday}
                type={type}
                control={control}
                register={register}
                errors={errors}
              />
            ))}
          </div>
        </section>

        <section aria-labelledby={`${FORM_ID}-rules`} className="grid gap-5">
          <h3 id={`${FORM_ID}-rules`} className="text-base font-semibold">
            {t('schedules.form.rules')}
          </h3>
          <FormField
            label={t('schedules.form.breakMinutes')}
            description={t('schedules.form.breakHint')}
            error={errors.breakMinutes?.message}
          >
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              max={240}
              step={5}
              className="tabular-nums"
              {...register('breakMinutes')}
            />
          </FormField>
          <FormField
            label={t('schedules.form.lateGrace')}
            description={t(`schedules.form.lateGraceHint.${type}`)}
            error={errors.lateGraceMinutes?.message}
          >
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              max={120}
              className="tabular-nums"
              {...register('lateGraceMinutes')}
            />
          </FormField>
          {type === 'fixed' && (
            <FormField
              label={t('schedules.form.earlyOutGrace')}
              description={t('schedules.form.earlyOutGraceHint')}
              error={errors.earlyOutGraceMinutes?.message}
            >
              <Input
                type="number"
                inputMode="numeric"
                min={0}
                max={120}
                className="tabular-nums"
                {...register('earlyOutGraceMinutes')}
              />
            </FormField>
          )}
        </section>
      </form>
    </FormDialog>
  )
}

interface DayRowProps {
  index: number
  weekday: number
  type: ScheduleType
  control: Control<FormInput, unknown, FormOutput>
  register: UseFormRegister<FormInput>
  errors: FieldErrors<FormInput>
}

/** One weekday: the working switch, then the times (fixed) or the required hours (flexible). */
function DayRow({ index, weekday, type, control, register, errors }: DayRowProps) {
  const { t } = useTranslation('attendance')
  const { t: tc } = useTranslation()
  const id = useId()
  const working = useWatch({ control, name: `days.${index}.working` })
  const dayErrors = errors.days?.[index]
  const error =
    dayErrors?.start?.message ??
    dayErrors?.end?.message ??
    dayErrors?.hours?.message ??
    dayErrors?.latestStart?.message
  const errorId = error ? `${id}-error` : undefined
  const name = tc(`weekdays.long.${weekday as 1 | 2 | 3 | 4 | 5 | 6 | 7}`)
  const field = (
    key: 'start' | 'end' | 'hours' | 'latestStart',
    label: string,
    input: 'time' | 'hours',
  ) => (
    <div className="grid min-w-0 gap-1.5">
      <Label htmlFor={`${id}-${key}`}>
        {label}
        <span className="sr-only"> {name}</span>
      </Label>
      <Input
        id={`${id}-${key}`}
        type={input === 'time' ? 'time' : 'text'}
        inputMode={input === 'hours' ? 'decimal' : undefined}
        className="tabular-nums"
        aria-invalid={dayErrors?.[key] ? true : undefined}
        aria-describedby={errorId}
        {...register(`days.${index}.${key}`)}
      />
    </div>
  )

  return (
    <div className="grid gap-3 rounded-lg border px-3 py-2">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <Label htmlFor={`${id}-working`} className="text-sm font-medium">
          {name}
        </Label>
        <div className="flex items-center gap-3">
          <span className="text-sm text-muted-foreground" aria-hidden="true">
            {working ? t('schedules.form.workingDay') : t('schedules.form.dayOff')}
          </span>
          <Controller
            control={control}
            name={`days.${index}.working`}
            render={({ field: switchField }) => (
              <Switch
                id={`${id}-working`}
                ref={switchField.ref}
                checked={switchField.value}
                onCheckedChange={switchField.onChange}
                onBlur={switchField.onBlur}
              />
            )}
          />
        </div>
      </div>
      {working && (
        <div className="grid grid-cols-2 gap-3 pb-1">
          {type === 'fixed' ? (
            <>
              {field('start', t('schedules.form.start'), 'time')}
              {field('end', t('schedules.form.end'), 'time')}
            </>
          ) : (
            <>
              {field('hours', t('schedules.form.hours'), 'hours')}
              {field('latestStart', t('schedules.form.latestStart'), 'time')}
            </>
          )}
        </div>
      )}
      {error && (
        <p id={errorId} className="pb-1 text-sm font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
