import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { CheckIcon, RefreshCwIcon, ShieldAlertIcon, TriangleAlertIcon } from 'lucide-react'
import { type ReactNode, useEffect, useId, useMemo, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { applyFieldErrors } from '@/api/field-errors'
import {
  getGetAttendancePolicyQueryKey,
  useGetAttendancePolicy,
  useUpdateAttendancePolicy,
} from '@/api/generated/endpoints/attendance/attendance'
import {
  type AttendancePolicy,
  LocationMode,
  type UpdateAttendancePolicyRequest,
  WorkArrangement,
} from '@/api/generated/model'
import { problemMessage } from '@/api/problem-message'
import { useActiveCompany } from '@/app/navigation'
import { FormField } from '@/components/form-field'
import { PageHeader } from '@/components/page-header'
import { NoAccessState, QueryStates } from '@/components/query-states'
import { SegmentedControl } from '@/components/segmented-control'
import { StickyActionBar } from '@/components/sticky-action-bar'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { mediaQueries } from '@/lib/media'
import { useMediaQuery } from '@/lib/use-media-query'
import { cn } from '@/lib/utils'
import { pageHelp } from '@/modules/help/content/page-help'
import { useCan } from '@/modules/iam/permissions'
import { isDay, todayIn, useCompanyTimezone } from '@/modules/people/dates'
import { RecomputeSheet } from './recompute-sheet'

const FORM_ID = 'attendance-policy-form'
const ARRANGEMENTS = Object.values(WorkArrangement)
/** The early clock-in limit shown when "Tanpa batas" is switched off again. */
const DEFAULT_EARLY_MINUTES = 120
/** The reminder delay (ATT-11) suggested when an admin turns the reminder on. */
const DEFAULT_REMINDER_MINUTES = 60

/**
 * "Kebijakan absensi" (ATT-03): how strict attendance is about location, accuracy and timing,
 * offline events and how long coordinates are kept. Readable with `attendance.policy.read`,
 * editable with `attendance.policy.update`.
 */
export function AttendancePolicyPage() {
  const { t } = useTranslation('attendance')
  const company = useActiveCompany()
  const can = useCan()
  if (!company || !can('attendance.policy.read', company.id)) {
    return (
      <>
        <PageHeader help={pageHelp.attendancePolicy} title={t('policy.title')} />
        <NoAccessState />
      </>
    )
  }
  return <PolicyLoader canUpdate={can('attendance.policy.update', company.id)} />
}

function PolicyLoader({ canUpdate }: { canUpdate: boolean }) {
  const { t } = useTranslation('attendance')
  const policy = useGetAttendancePolicy()
  if (policy.data) return <PolicyForm policy={policy.data} canUpdate={canUpdate} />
  return (
    <>
      <PageHeader
        help={pageHelp.attendancePolicy}
        title={t('policy.title')}
        description={t('policy.description')}
      />
      <QueryStates
        query={policy}
        loading={
          <div className="grid max-w-2xl gap-4" aria-busy="true">
            <Skeleton className="h-72 w-full rounded-xl" />
            <Skeleton className="h-40 w-full rounded-xl" />
          </div>
        }
      >
        {null}
      </QueryStates>
    </>
  )
}

function valuesOf(policy: AttendancePolicy) {
  return {
    requireLocation: policy.requireLocation,
    locationMode: policy.locationMode,
    flaggedArrangements: [...policy.flaggedArrangements],
    noteRequiredWhenFlagged: policy.noteRequiredWhenFlagged,
    accuracyThresholdM: String(policy.accuracyThresholdM),
    noEarlyLimit: policy.clockInEarlyMinutes === null,
    clockInEarlyMinutes: String(policy.clockInEarlyMinutes ?? DEFAULT_EARLY_MINUTES),
    maxShiftHours: String(policy.maxShiftHours),
    allowOffline: policy.allowOffline,
    offlineMaxAgeHours: String(policy.offlineMaxAgeHours),
    locationRetentionDays: String(policy.locationRetentionDays),
    attendanceStartDate: policy.attendanceStartDate,
    clockOutReminder: policy.clockOutReminderMinutes !== null,
    clockOutReminderMinutes: String(policy.clockOutReminderMinutes ?? DEFAULT_REMINDER_MINUTES),
    correctionWindowDays: String(policy.correctionWindowDays),
    noCorrectionLimit: policy.correctionMonthlyLimit === null,
    correctionMonthlyLimit: String(policy.correctionMonthlyLimit ?? DEFAULT_CORRECTION_LIMIT),
  }
}

/** The monthly limit offered when "Tanpa batas" is switched off (ATT-12). */
const DEFAULT_CORRECTION_LIMIT = 3

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((item) => b.includes(item))
}

function PolicyForm({ policy, canUpdate }: { policy: AttendancePolicy; canUpdate: boolean }) {
  const { t } = useTranslation('attendance')
  const company = useActiveCompany()
  const can = useCan()
  const canRecompute = Boolean(company && can('attendance.day.recompute', company.id))
  const [recomputing, setRecomputing] = useState(false)
  const today = todayIn(useCompanyTimezone())
  const { t: tc } = useTranslation()
  const queryClient = useQueryClient()
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const update = useUpdateAttendancePolicy()
  const ids = {
    location: useId(),
    time: useId(),
    offline: useId(),
    corrections: useId(),
    privacy: useId(),
    calculation: useId(),
  }

  const schema = useMemo(() => {
    const whole = (min: number, max: number, message: string) =>
      z
        .string()
        .transform((value) => (value.trim() === '' ? Number.NaN : Number(value)))
        .refine((value) => Number.isInteger(value) && value >= min && value <= max, {
          error: message,
        })
    return z
      .object({
        requireLocation: z.boolean(),
        locationMode: z.enum(LocationMode),
        flaggedArrangements: z.array(z.enum(WorkArrangement)),
        noteRequiredWhenFlagged: z.boolean(),
        accuracyThresholdM: whole(10, 1000, t('policy.accuracyRange')),
        noEarlyLimit: z.boolean(),
        clockInEarlyMinutes: z.string(),
        maxShiftHours: whole(4, 24, t('policy.maxShiftRange')),
        allowOffline: z.boolean(),
        offlineMaxAgeHours: whole(1, 168, t('policy.offlineMaxAgeRange')),
        locationRetentionDays: whole(90, 1825, t('policy.retentionRange')),
        attendanceStartDate: z.string().refine(isDay, { error: t('policy.startDateRequired') }),
        clockOutReminder: z.boolean(),
        clockOutReminderMinutes: z.string(),
        correctionWindowDays: whole(1, 60, t('policy.correctionWindowRange')),
        noCorrectionLimit: z.boolean(),
        correctionMonthlyLimit: z.string(),
      })
      .superRefine((values, context) => {
        if (isDay(values.attendanceStartDate) && values.attendanceStartDate > today) {
          context.addIssue({
            code: 'custom',
            path: ['attendanceStartDate'],
            message: t('policy.startDateFuture'),
          })
        }
        if (values.clockOutReminder) {
          const reminder = Number(values.clockOutReminderMinutes)
          if (
            values.clockOutReminderMinutes.trim() === '' ||
            !Number.isInteger(reminder) ||
            reminder < 15 ||
            reminder > 480
          ) {
            context.addIssue({
              code: 'custom',
              path: ['clockOutReminderMinutes'],
              message: t('policy.clockOutReminderRange'),
            })
          }
        }
        if (!values.noCorrectionLimit) {
          const limit = Number(values.correctionMonthlyLimit)
          if (
            values.correctionMonthlyLimit.trim() === '' ||
            !Number.isInteger(limit) ||
            limit < 1 ||
            limit > 31
          ) {
            context.addIssue({
              code: 'custom',
              path: ['correctionMonthlyLimit'],
              message: t('policy.correctionLimitRange'),
            })
          }
        }
        if (values.noEarlyLimit) return
        const minutes = Number(values.clockInEarlyMinutes)
        if (
          values.clockInEarlyMinutes.trim() === '' ||
          !Number.isInteger(minutes) ||
          minutes < 0 ||
          minutes > 720
        ) {
          context.addIssue({
            code: 'custom',
            path: ['clockInEarlyMinutes'],
            message: t('policy.earlyRange'),
          })
        }
      })
  }, [t, today])

  const {
    control,
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty, isSubmitting, dirtyFields },
  } = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: valuesOf(policy),
  })

  // Another admin changed the policy: show it unless this one is editing.
  useEffect(() => {
    if (!isDirty) reset(valuesOf(policy))
  }, [policy, isDirty, reset])

  const [locationMode, noEarlyLimit, allowOffline, retention, clockOutReminder, noCorrectionLimit] =
    useWatch({
      control,
      name: [
        'locationMode',
        'noEarlyLimit',
        'allowOffline',
        'locationRetentionDays',
        'clockOutReminder',
        'noCorrectionLimit',
      ],
    })
  const shortensRetention = Number(retention) < policy.locationRetentionDays

  const onSubmit = handleSubmit(async (values) => {
    const changes: UpdateAttendancePolicyRequest = {}
    if (dirtyFields.requireLocation) changes.requireLocation = values.requireLocation
    if (dirtyFields.locationMode) changes.locationMode = values.locationMode
    if (
      dirtyFields.flaggedArrangements &&
      !sameSet(values.flaggedArrangements, policy.flaggedArrangements)
    ) {
      changes.flaggedArrangements = values.flaggedArrangements
    }
    if (dirtyFields.noteRequiredWhenFlagged) {
      changes.noteRequiredWhenFlagged = values.noteRequiredWhenFlagged
    }
    if (dirtyFields.accuracyThresholdM) changes.accuracyThresholdM = values.accuracyThresholdM
    const early = values.noEarlyLimit ? null : Number(values.clockInEarlyMinutes)
    if (early !== policy.clockInEarlyMinutes) changes.clockInEarlyMinutes = early
    if (dirtyFields.maxShiftHours) changes.maxShiftHours = values.maxShiftHours
    const reminder = values.clockOutReminder ? Number(values.clockOutReminderMinutes) : null
    if (reminder !== policy.clockOutReminderMinutes) changes.clockOutReminderMinutes = reminder
    if (dirtyFields.correctionWindowDays) {
      changes.correctionWindowDays = values.correctionWindowDays
    }
    const limit = values.noCorrectionLimit ? null : Number(values.correctionMonthlyLimit)
    if (limit !== policy.correctionMonthlyLimit) changes.correctionMonthlyLimit = limit
    if (dirtyFields.allowOffline) changes.allowOffline = values.allowOffline
    if (dirtyFields.offlineMaxAgeHours) changes.offlineMaxAgeHours = values.offlineMaxAgeHours
    if (dirtyFields.locationRetentionDays) {
      changes.locationRetentionDays = values.locationRetentionDays
    }
    if (values.attendanceStartDate !== policy.attendanceStartDate) {
      changes.attendanceStartDate = values.attendanceStartDate
    }
    try {
      const updated = await update.mutateAsync({ data: changes })
      queryClient.setQueryData(getGetAttendancePolicyQueryKey(), updated)
      reset(valuesOf(updated))
      toast.success(t('policy.saved'))
    } catch (error) {
      const fields = [
        'requireLocation',
        'locationMode',
        'flaggedArrangements',
        'noteRequiredWhenFlagged',
        'accuracyThresholdM',
        'clockInEarlyMinutes',
        'maxShiftHours',
        'allowOffline',
        'offlineMaxAgeHours',
        'locationRetentionDays',
        'attendanceStartDate',
        'clockOutReminderMinutes',
        'correctionWindowDays',
        'correctionMonthlyLimit',
      ] as const
      if (!applyFieldErrors(tc, error, fields, setError)) toast.error(problemMessage(tc, error))
    }
  })

  const saveButton = canUpdate && (
    <Button type="submit" form={FORM_ID} disabled={!isDirty || isSubmitting}>
      {isSubmitting ? tc('actions.saving') : tc('actions.save')}
    </Button>
  )
  const sections = [
    { id: ids.location, label: t('policy.sections.location') },
    { id: ids.time, label: t('policy.sections.time') },
    { id: ids.offline, label: t('policy.sections.offline') },
    { id: ids.corrections, label: t('policy.sections.corrections') },
    { id: ids.privacy, label: t('policy.sections.privacy') },
    { id: ids.calculation, label: t('policy.sections.calculation') },
  ]
  const switchField = (
    name:
      | 'requireLocation'
      | 'noteRequiredWhenFlagged'
      | 'noEarlyLimit'
      | 'allowOffline'
      | 'clockOutReminder'
      | 'noCorrectionLimit',
    label: string,
    hint: string,
    disabled = false,
  ) => (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <SwitchRow
          label={label}
          hint={hint}
          checked={field.value}
          onCheckedChange={field.onChange}
          disabled={!canUpdate || disabled}
        />
      )}
    />
  )
  const numberField = (
    name:
      | 'accuracyThresholdM'
      | 'clockInEarlyMinutes'
      | 'maxShiftHours'
      | 'offlineMaxAgeHours'
      | 'clockOutReminderMinutes'
      | 'locationRetentionDays'
      | 'correctionWindowDays'
      | 'correctionMonthlyLimit',
    label: string,
    hint: string,
    range: { min: number; max: number; step?: number },
  ) => (
    <FormField label={label} description={hint} error={errors[name]?.message}>
      <Input
        type="number"
        inputMode="numeric"
        min={range.min}
        max={range.max}
        step={range.step ?? 1}
        className="tabular-nums sm:max-w-48"
        {...register(name)}
      />
    </FormField>
  )

  return (
    <>
      <PageHeader
        help={pageHelp.attendancePolicy}
        title={t('policy.title')}
        description={t('policy.description')}
        actions={isDesktop ? saveButton : undefined}
      />
      <div className="grid gap-8 lg:grid-cols-[12rem_minmax(0,1fr)]">
        <nav aria-label={t('policy.sectionNav')} className="hidden lg:block">
          <ul className="sticky top-(--sticky-top) grid gap-1">
            {sections.map((section) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  onClick={(event) => {
                    event.preventDefault()
                    document.getElementById(section.id)?.scrollIntoView({ block: 'start' })
                  }}
                  className="flex h-10 items-center rounded-md px-3 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                >
                  {section.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <form id={FORM_ID} noValidate onSubmit={onSubmit} className="grid max-w-2xl gap-8">
          {!canUpdate && (
            <p className="rounded-lg bg-info/12 px-3 py-2.5 text-sm font-medium text-info">
              {t('policy.readOnly')}
            </p>
          )}
          <fieldset disabled={!canUpdate} className="grid min-w-0 gap-8">
            <PolicySection id={ids.location} title={t('policy.sections.location')}>
              {switchField(
                'requireLocation',
                t('policy.requireLocation'),
                t('policy.requireLocationHint'),
              )}
              <Controller
                control={control}
                name="locationMode"
                render={({ field }) => (
                  <div className="grid gap-2">
                    <SegmentedControl
                      label={t('policy.locationMode')}
                      value={field.value}
                      onValueChange={field.onChange}
                      options={Object.values(LocationMode).map((mode) => ({
                        value: mode,
                        label: t(`policy.modes.${mode}`),
                      }))}
                    />
                    <p className="text-sm text-muted-foreground">
                      {t(`policy.modeHints.${field.value}`)}
                    </p>
                  </div>
                )}
              />
              <Controller
                control={control}
                name="flaggedArrangements"
                render={({ field }) => (
                  <ArrangementChips
                    value={field.value}
                    onChange={field.onChange}
                    disabled={!canUpdate || locationMode !== 'flag'}
                  />
                )}
              />
              {switchField(
                'noteRequiredWhenFlagged',
                t('policy.noteRequired'),
                t('policy.noteRequiredHint'),
              )}
              {numberField('accuracyThresholdM', t('policy.accuracy'), t('policy.accuracyHint'), {
                min: 10,
                max: 1000,
                step: 5,
              })}
            </PolicySection>

            <PolicySection id={ids.time} title={t('policy.sections.time')}>
              {switchField('noEarlyLimit', t('policy.noEarlyLimit'), t('policy.noEarlyLimitHint'))}
              {!noEarlyLimit &&
                numberField('clockInEarlyMinutes', t('policy.early'), t('policy.earlyHint'), {
                  min: 0,
                  max: 720,
                  step: 15,
                })}
              {numberField('maxShiftHours', t('policy.maxShift'), t('policy.maxShiftHint'), {
                min: 4,
                max: 24,
              })}
              {switchField(
                'clockOutReminder',
                t('policy.clockOutReminder'),
                t('policy.clockOutReminderHint'),
              )}
              {clockOutReminder &&
                numberField(
                  'clockOutReminderMinutes',
                  t('policy.clockOutReminderMinutes'),
                  t('policy.clockOutReminderMinutesHint'),
                  { min: 15, max: 480, step: 15 },
                )}
            </PolicySection>

            <PolicySection id={ids.offline} title={t('policy.sections.offline')}>
              {switchField('allowOffline', t('policy.allowOffline'), t('policy.allowOfflineHint'))}
              {allowOffline &&
                numberField(
                  'offlineMaxAgeHours',
                  t('policy.offlineMaxAge'),
                  t('policy.offlineMaxAgeHint'),
                  { min: 1, max: 168 },
                )}
            </PolicySection>

            <PolicySection id={ids.corrections} title={t('policy.sections.corrections')}>
              {numberField(
                'correctionWindowDays',
                t('policy.correctionWindow'),
                t('policy.correctionWindowHint'),
                { min: 1, max: 60 },
              )}
              {switchField(
                'noCorrectionLimit',
                t('policy.noCorrectionLimit'),
                t('policy.noCorrectionLimitHint'),
              )}
              {!noCorrectionLimit &&
                numberField(
                  'correctionMonthlyLimit',
                  t('policy.correctionLimit'),
                  t('policy.correctionLimitHint'),
                  { min: 1, max: 31 },
                )}
            </PolicySection>

            <PolicySection id={ids.privacy} title={t('policy.sections.privacy')}>
              {numberField(
                'locationRetentionDays',
                t('policy.retention'),
                t('policy.retentionHint'),
                { min: 90, max: 1825 },
              )}
              <p
                className={cn(
                  'flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm font-medium',
                  shortensRetention ? 'bg-warning/12 text-warning' : 'bg-muted text-foreground',
                )}
              >
                {shortensRetention ? (
                  <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                ) : (
                  <ShieldAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                )}
                {shortensRetention ? t('policy.retentionShorter') : t('policy.retentionWarning')}
              </p>
            </PolicySection>
          </fieldset>
          {/* Outside the fieldset: recomputing needs its own permission, not the policy's. */}
          <PolicySection id={ids.calculation} title={t('policy.sections.calculation')}>
            <FormField
              label={t('policy.startDate')}
              description={t('policy.startDateHint')}
              error={errors.attendanceStartDate?.message}
            >
              <Input
                type="date"
                max={today}
                readOnly={!canUpdate}
                className="sm:max-w-48"
                {...register('attendanceStartDate')}
              />
            </FormField>
            {canRecompute && (
              <div className="grid gap-2">
                <p className="text-sm text-muted-foreground">{t('policy.recomputeHint')}</p>
                <Button
                  type="button"
                  variant="outline"
                  className="sm:justify-self-start"
                  onClick={() => setRecomputing(true)}
                >
                  <RefreshCwIcon aria-hidden="true" />
                  {t('policy.recompute')}
                </Button>
              </div>
            )}
          </PolicySection>
          {!isDesktop && saveButton && <StickyActionBar>{saveButton}</StickyActionBar>}
        </form>
      </div>
      {canRecompute && (
        <RecomputeSheet open={recomputing} onOpenChange={setRecomputing} today={today} />
      )}
    </>
  )
}

function PolicySection({
  id,
  title,
  children,
}: {
  id: string
  title: string
  children: ReactNode
}) {
  return (
    <section aria-labelledby={id} className="grid gap-3">
      <h2 id={id} className="scroll-mt-8 text-base font-semibold">
        {title}
      </h2>
      <Card>
        <CardContent className="grid gap-6">{children}</CardContent>
      </Card>
    </section>
  )
}

interface SwitchRowProps {
  label: string
  hint: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  disabled?: boolean
}

/** A setting saved with the form: label and help text on the left, the switch on the right. */
function SwitchRow({ label, hint, checked, onCheckedChange, disabled }: SwitchRowProps) {
  const id = useId()
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="grid min-w-0 gap-1.5">
        <Label htmlFor={id}>{label}</Label>
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      </div>
      <div className="flex min-h-11 shrink-0 items-center lg:min-h-0">
        <Switch
          id={id}
          aria-describedby={`${id}-hint`}
          checked={checked}
          onCheckedChange={onCheckedChange}
          disabled={disabled}
        />
      </div>
    </div>
  )
}

interface ArrangementChipsProps {
  value: readonly WorkArrangement[]
  onChange: (value: WorkArrangement[]) => void
  disabled: boolean
}

/** Whose events are flagged outside a work location: toggle chips on native checkboxes. */
function ArrangementChips({ value, onChange, disabled }: ArrangementChipsProps) {
  const { t } = useTranslation('attendance')
  const { t: tp } = useTranslation('people')
  const hintId = useId()
  const toggle = (arrangement: WorkArrangement, checked: boolean) => {
    const next = new Set(value)
    if (checked) next.add(arrangement)
    else next.delete(arrangement)
    onChange(ARRANGEMENTS.filter((candidate) => next.has(candidate)))
  }
  return (
    <fieldset className="grid min-w-0 gap-2" aria-describedby={hintId} disabled={disabled}>
      <legend className="mb-2 text-sm leading-none font-medium">{t('policy.arrangements')}</legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {ARRANGEMENTS.map((arrangement) => {
          const checked = value.includes(arrangement)
          return (
            <label
              key={arrangement}
              className={cn(
                'relative flex min-h-11 cursor-pointer items-center justify-center gap-1 rounded-md border px-2 text-sm font-medium transition-colors select-none lg:min-h-10',
                'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring',
                'has-disabled:cursor-not-allowed has-disabled:opacity-60',
                checked
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-input text-foreground hover:bg-accent',
              )}
            >
              <input
                type="checkbox"
                className="sr-only"
                checked={checked}
                onChange={(event) => toggle(arrangement, event.target.checked)}
              />
              {checked && <CheckIcon className="size-4 shrink-0" aria-hidden="true" />}
              {tp(`workArrangement.${arrangement}`)}
            </label>
          )
        })}
      </div>
      <p id={hintId} className="text-sm text-muted-foreground">
        {t('policy.arrangementsHint')}
      </p>
    </fieldset>
  )
}
