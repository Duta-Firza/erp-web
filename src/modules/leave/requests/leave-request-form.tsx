import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  ArrowLeftIcon,
  CalendarCheckIcon,
  ChevronDownIcon,
  CircleAlertIcon,
  TriangleAlertIcon,
  WifiOffIcon,
} from 'lucide-react'
import { type ReactNode, useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  previewEmployeeLeaveRequest,
  previewLeaveRequest,
  submitLeaveRequest,
  useListMyLeaveTypes,
} from '@/api/generated/endpoints/leave/leave'
import type { LeavePreview, LeaveRequestDetail } from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { useActiveCompany } from '@/app/navigation'
import { EmptyState } from '@/components/empty-state'
import { FormField } from '@/components/form-field'
import { PageHeader } from '@/components/page-header'
import { QueryStates } from '@/components/query-states'
import { SegmentedControl } from '@/components/segmented-control'
import { StatusBadge } from '@/components/status-badge'
import { StickyActionBar } from '@/components/sticky-action-bar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { useDebouncedValue } from '@/lib/use-debounced-value'
import { useOnlineStatus } from '@/lib/use-online-status'
import { cn } from '@/lib/utils'
import { uuidv7 } from '@/lib/uuid'
import { invalidateApprovals } from '@/modules/approvals/use-approvals-summary'
import { pageHelp } from '@/modules/help/content/page-help'
import { formatDay } from '@/modules/people/dates'
import { formatDays } from '../leave-parts'
import { ColleaguePicker, type PickedColleague, type RequestableType, TypePicker } from './pickers'
import {
  AttachmentField,
  type LeaveRuleError,
  ruleErrorOf,
  useLeaveErrorMessage,
} from './request-parts'

const FORM_ID = 'leave-request-form'

export interface LeaveFormValues {
  type: RequestableType | undefined
  startDate: string
  endDate: string
  halfDay: boolean
  halfDayPart: 'first_half' | 'second_half'
  reason: string
  attachment: { id: string; fileName: string } | null
  handover: PickedColleague | null
}

/** The summary line: "3 hari kerja · Sab, Min dan 25 Des (Natal) tidak dihitung". */
function useSummaryLine() {
  const { t, i18n } = useTranslation('leave')
  const language = i18n.resolvedLanguage ?? 'id'
  return (preview: LeavePreview, counting: 'working_days' | 'calendar_days') => {
    const count = preview.daysCount
    const days = formatDays(count, language)
    const total =
      counting === 'calendar_days'
        ? t('request.daysCalendar', { count, days })
        : t('request.daysWorking', { count, days })
    const skipped = preview.days.filter((day) => !day.counted)
    if (skipped.length === 0) return total
    const names = skipped.map((day) => {
      const label = new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : 'id-ID', {
        day: 'numeric',
        month: 'short',
        timeZone: 'UTC',
      }).format(new Date(`${day.date}T00:00:00Z`))
      return day.holidayName ? `${label} (${day.holidayName})` : label
    })
    const list = new Intl.ListFormat(language === 'en' ? 'en-GB' : 'id-ID', {
      type: 'conjunction',
    }).format(names)
    return `${total} · ${t('request.notCounted', { dates: list })}`
  }
}

function SummaryCard({
  preview,
  counting,
  pending,
}: {
  preview: LeavePreview | undefined
  counting: 'working_days' | 'calendar_days'
  pending: boolean
}) {
  const { t, i18n } = useTranslation('leave')
  const language = i18n.resolvedLanguage ?? 'id'
  const summary = useSummaryLine()
  const [open, setOpen] = useState(false)
  const listId = useId()
  return (
    <section className="grid gap-3 rounded-xl border bg-card p-4" aria-live="polite">
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <CalendarCheckIcon className="size-5 text-muted-foreground" aria-hidden="true" />
        {t('request.summaryTitle')}
      </h2>
      {!preview ? (
        <p className="text-sm text-muted-foreground">
          {pending ? t('request.summaryCounting') : t('request.summaryEmpty')}
        </p>
      ) : (
        <>
          <p className="text-sm font-medium text-pretty">{summary(preview, counting)}</p>
          {preview.days.length > 1 && (
            <Button
              type="button"
              variant="link"
              className="h-11 justify-self-start px-0 lg:h-9"
              aria-expanded={open}
              aria-controls={listId}
              onClick={() => setOpen((value) => !value)}
            >
              <ChevronDownIcon
                className={cn('transition-transform', open && 'rotate-180')}
                aria-hidden="true"
              />
              {open ? t('request.hideDays') : t('request.showDays')}
            </Button>
          )}
          {(open || preview.days.length === 1) && (
            <ul id={listId} className="grid gap-1 text-sm">
              {preview.days.map((day) => (
                <li key={day.date} className="flex flex-wrap justify-between gap-x-3">
                  <span className={cn(!day.counted && 'text-muted-foreground')}>
                    {formatDay(day.date, language)}
                  </span>
                  <span className={cn('text-right', !day.counted && 'text-muted-foreground')}>
                    {day.counted
                      ? day.amount === 0.5
                        ? t('request.halfAmount')
                        : t('request.dayReasons.counted')
                      : day.reason === 'holiday'
                        ? t('request.dayReasons.holiday', { name: day.holidayName ?? '' })
                        : t(`request.dayReasons.${day.reason}`)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  )
}

function BalanceCard({ preview }: { preview: LeavePreview }) {
  const { t, i18n } = useTranslation('leave')
  const language = i18n.resolvedLanguage ?? 'id'
  if (preview.periods.length === 0) return null
  return (
    <section className="grid gap-3 rounded-xl border bg-card p-4" aria-live="polite">
      <h2 className="text-base font-semibold">{t('request.balanceTitle')}</h2>
      <ul className="grid gap-2">
        {preview.periods.map((period) => (
          <li key={period.periodStart} className="grid gap-1">
            <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              {t('request.balanceYear', { year: period.periodStart.slice(0, 4) })}
              {period.projected && (
                <StatusBadge status="info">{t('request.projected')}</StatusBadge>
              )}
            </p>
            <p
              className={cn(
                'text-base font-semibold tabular-nums',
                period.after < 0 && 'text-destructive',
              )}
            >
              {t('request.balanceLine', {
                available: formatDays(period.available, language),
                after: formatDays(period.after, language),
              })}
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}

interface LeaveRequestFormProps {
  title: string
  description?: string
  backTo: ReactNode
  /** The types that can be requested, from `/me/leave/types` (or the employee's, for HR). */
  types: readonly RequestableType[]
  initialTypeId?: string
  /** Extra fields before the form (HR: the employee) and after it (HR: the note). */
  before?: ReactNode
  after?: ReactNode
  /** Whether the form may be sent (HR: an employee and a note). */
  ready?: boolean
  submitLabel: string
  /** Sends the request with its Idempotency-Key; resolves with the saved request. */
  submit: (values: LeaveFormValues, idempotencyKey: string) => Promise<LeaveRequestDetail>
  onSubmitted: (request: LeaveRequestDetail) => void
  /**
   * Whose leave it previews: undefined for one's own, an employee ID for HR (LEV-08), or null while
   * HR has not chosen the employee yet (no preview).
   */
  previewFor?: string | null
  /** HR recording skips the notice, backdating and attachment rules (LEV-08). */
  skipAttachment?: boolean
}

/**
 * The leave request form (LEV-04; reused by HR in LEV-08): the type, the dates and the half day,
 * the live day-by-day preview and the balance before and after, the reason, the attachment and the
 * handover person, with warnings that do not block and errors that do. Full screen with a sticky
 * "Kirim pengajuan" on phones; two columns from 1024 px with the summary sticky on the right.
 */
export function LeaveRequestForm({
  title,
  description,
  backTo,
  types,
  initialTypeId,
  before,
  after,
  ready = true,
  submitLabel,
  submit,
  onSubmitted,
  previewFor,
  skipAttachment = false,
}: LeaveRequestFormProps) {
  const { t, i18n } = useTranslation('leave')
  const { t: tc } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'id'
  const online = useOnlineStatus()
  const halfDayId = useId()
  const leaveError = useLeaveErrorMessage()
  const [values, setValues] = useState<LeaveFormValues>(() => ({
    type: types.find((type) => type.id === initialTypeId && type.eligible),
    startDate: '',
    endDate: '',
    halfDay: false,
    halfDayPart: 'first_half',
    reason: '',
    attachment: null,
    handover: null,
  }))
  const [key] = useState(uuidv7)
  const [submitting, setSubmitting] = useState(false)
  const [refusal, setRefusal] = useState<LeaveRuleError>()
  const set = (changes: Partial<LeaveFormValues>) => {
    setRefusal(undefined)
    setValues((current) => ({ ...current, ...changes }))
  }
  const type = values.type
  const oneDay = values.startDate !== '' && values.startDate === values.endDate
  const halfDay = values.halfDay && oneDay && Boolean(type?.rules.allowHalfDay)

  const body = useDebouncedValue(
    useMemo(
      () =>
        type && values.startDate && values.endDate
          ? {
              leaveTypeId: type.id,
              startDate: values.startDate,
              endDate: values.endDate,
              halfDayPart: halfDay ? values.halfDayPart : null,
            }
          : undefined,
      [type, values.startDate, values.endDate, halfDay, values.halfDayPart],
    ),
    300,
  )
  const preview = useQuery({
    queryKey: ['leave-request-preview', previewFor ?? 'me', body],
    queryFn: ({ signal }) =>
      body
        ? previewFor
          ? previewEmployeeLeaveRequest(previewFor, body, { signal })
          : previewLeaveRequest(body, { signal })
        : undefined,
    enabled: body !== undefined && online && previewFor !== null,
    placeholderData: keepPreviousData,
    retry: false,
  })
  const data = body ? preview.data : undefined
  const errors = [...(data?.errors ?? []), ...(refusal ? [refusal] : [])] as LeaveRuleError[]
  const attachmentRequired = !skipAttachment && Boolean(data?.attachment.required)
  const attachmentAllowed = data
    ? data.attachment.allowed
    : type !== undefined && type.rules.attachmentMode !== 'none'
  const reasonValid = values.reason.trim().length >= 3
  const canSubmit =
    ready &&
    online &&
    type !== undefined &&
    values.startDate !== '' &&
    values.endDate !== '' &&
    reasonValid &&
    (!attachmentRequired || values.attachment !== null) &&
    (data?.errors.length ?? 0) === 0 &&
    !submitting

  const send = async () => {
    if (!canSubmit) return
    setSubmitting(true)
    try {
      const saved = await submit({ ...values, halfDay }, key)
      onSubmitted(saved)
    } catch (error) {
      const rule = ruleErrorOf(error)
      if (
        rule &&
        (rule.code.startsWith('LEAVE_') ||
          rule.code === 'ATTACHMENT_INVALID' ||
          rule.code === 'HANDOVER_INVALID')
      ) {
        setRefusal(rule)
      } else {
        toast.error(problemMessage(tc, error))
      }
    } finally {
      setSubmitting(false)
    }
  }

  const warningText = (warning: { code: string; dates?: string[] }) => {
    const dates = (warning.dates ?? []).map((date) => formatDay(date, language)).join(', ')
    return warning.code === 'attendance_recorded' || warning.code === 'handover_on_leave'
      ? t(`request.warnings.${warning.code}`, { dates })
      : warning.code
  }

  return (
    <>
      {backTo}
      <PageHeader help={pageHelp.leaveRequest} title={title} description={description} />
      {!online && (
        <p className="mb-4 flex items-start gap-2 rounded-lg bg-warning/12 px-3 py-2.5 text-sm font-medium text-warning">
          <WifiOffIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t('request.offline')}
        </p>
      )}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <form
          id={FORM_ID}
          className="grid min-w-0 gap-5"
          onSubmit={(event) => {
            event.preventDefault()
            void send()
          }}
        >
          {before}
          <TypePicker
            types={types}
            value={type}
            onChange={(next) =>
              set({
                type: next,
                halfDay: next.rules.allowHalfDay ? values.halfDay : false,
                attachment: next.rules.attachmentMode === 'none' ? null : values.attachment,
              })
            }
          />
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField label={t('request.start')} required>
              <Input
                type="date"
                value={values.startDate}
                onChange={(event) => {
                  const startDate = event.target.value
                  set({
                    startDate,
                    endDate:
                      values.endDate === '' || values.endDate < startDate
                        ? startDate
                        : values.endDate,
                  })
                }}
              />
            </FormField>
            <FormField label={t('request.end')} required>
              <Input
                type="date"
                min={values.startDate || undefined}
                value={values.endDate}
                onChange={(event) => set({ endDate: event.target.value })}
              />
            </FormField>
          </div>
          {type?.rules.allowHalfDay && oneDay && (
            <div className="grid gap-3">
              <div className="flex items-start justify-between gap-4">
                <div className="grid gap-1">
                  <Label htmlFor={halfDayId}>{t('request.halfDay')}</Label>
                  <p className="text-sm text-muted-foreground">{t('request.halfDayHint')}</p>
                </div>
                <div className="flex min-h-11 items-center lg:min-h-0">
                  <Switch
                    id={halfDayId}
                    checked={values.halfDay}
                    onCheckedChange={(checked) => set({ halfDay: checked })}
                  />
                </div>
              </div>
              {values.halfDay && (
                <SegmentedControl
                  label={t('request.halfDayPart')}
                  value={values.halfDayPart}
                  options={[
                    { value: 'first_half', label: t('request.parts.first_half') },
                    { value: 'second_half', label: t('request.parts.second_half') },
                  ]}
                  onValueChange={(halfDayPart) => set({ halfDayPart })}
                />
              )}
            </div>
          )}
          <div className="grid gap-4 lg:hidden">
            <SummaryCard
              preview={data}
              counting={type?.rules.counting ?? 'working_days'}
              pending={preview.isFetching}
            />
            {data && <BalanceCard preview={data} />}
          </div>
          <FormField label={t('request.reason')} description={t('request.reasonHint')} required>
            <Textarea
              value={values.reason}
              rows={3}
              maxLength={500}
              onChange={(event) => set({ reason: event.target.value })}
            />
          </FormField>
          {attachmentAllowed && (
            <AttachmentField
              value={values.attachment}
              onChange={(attachment) => set({ attachment })}
              required={attachmentRequired}
            />
          )}
          <ColleaguePicker
            label={t('request.handover')}
            description={t('request.handoverHint')}
            value={values.handover}
            onChange={(handover) => set({ handover })}
          />
          {after}
          {(data?.warnings.length ?? 0) > 0 && (
            <section className="grid gap-2 rounded-lg bg-warning/12 px-3 py-2.5 text-sm text-warning">
              <h2 className="flex items-center gap-2 font-semibold">
                <TriangleAlertIcon className="size-4" aria-hidden="true" />
                {t('request.warningsTitle')}
              </h2>
              <ul className="grid gap-1 pl-6">
                {data?.warnings.map((warning) => (
                  <li key={warning.code}>{warningText(warning)}</li>
                ))}
              </ul>
            </section>
          )}
          {errors.length > 0 && (
            <ul role="alert" className="grid gap-2">
              {errors.map((error) => (
                <li
                  key={error.code}
                  className="flex items-start gap-2 rounded-lg bg-destructive/12 px-3 py-2.5 text-sm font-medium text-destructive"
                >
                  <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  {leaveError(error)}
                </li>
              ))}
            </ul>
          )}
          <StickyActionBar>
            <Button type="submit" form={FORM_ID} disabled={!canSubmit}>
              {submitting ? tc('actions.saving') : submitLabel}
            </Button>
          </StickyActionBar>
        </form>
        <aside className="hidden min-w-0 gap-4 lg:sticky lg:top-(--sticky-top) lg:grid">
          <SummaryCard
            preview={data}
            counting={type?.rules.counting ?? 'working_days'}
            pending={preview.isFetching}
          />
          {data && <BalanceCard preview={data} />}
        </aside>
      </div>
    </>
  )
}

/** The way back to "Cuti" from a leave page. */
export function LeaveBackLink() {
  const { t } = useTranslation('leave')
  const company = useActiveCompany()
  return (
    <Button variant="ghost" className="-ml-3 mb-2 text-muted-foreground" asChild>
      <Link to="/$company/leave" params={{ company: company?.code.toLowerCase() ?? '' }}>
        <ArrowLeftIcon aria-hidden="true" />
        {t('request.back')}
      </Link>
    </Button>
  )
}

/**
 * "Ajukan cuti" (`/$company/leave/requests/new?type=`, LEV-04): the employee's own request, with
 * the types from `/me/leave/types`. A member without an employment sees why there is no form.
 */
export function NewLeaveRequestPage({ typeId }: { typeId?: string }) {
  const { t } = useTranslation('leave')
  const company = useActiveCompany()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const types = useListMyLeaveTypes({ query: { retry: false } })
  const code = company?.code.toLowerCase() ?? ''
  const notEmployee = isApiProblem(types.error) && types.error.code === 'NOT_AN_EMPLOYEE'

  if (notEmployee) {
    return (
      <>
        <LeaveBackLink />
        <PageHeader help={pageHelp.leaveRequest} title={t('request.newTitle')} />
        <EmptyState
          illustration="thinking"
          illustrationSize="sm"
          title={t('request.notEmployee')}
          description={t('request.notEmployeeHint')}
        />
      </>
    )
  }
  return (
    <QueryStates
      query={types}
      loading={<Skeleton className="h-96 w-full rounded-xl" aria-busy="true" />}
    >
      {types.data &&
        (types.data.length === 0 ? (
          <>
            <LeaveBackLink />
            <PageHeader help={pageHelp.leaveRequest} title={t('request.newTitle')} />
            <EmptyState title={t('request.noTypes')} />
          </>
        ) : (
          <LeaveRequestForm
            title={t('request.newTitle')}
            description={t('request.newDescription')}
            backTo={<LeaveBackLink />}
            types={types.data}
            initialTypeId={typeId}
            submitLabel={t('request.submit')}
            submit={(values, idempotencyKey) =>
              submitLeaveRequest(
                {
                  leaveTypeId: values.type?.id ?? '',
                  startDate: values.startDate,
                  endDate: values.endDate,
                  halfDayPart: values.halfDay ? values.halfDayPart : null,
                  reason: values.reason.trim(),
                  attachmentFileId: values.attachment?.id ?? null,
                  handoverEmployeeId: values.handover?.employeeId ?? null,
                },
                { headers: { 'Idempotency-Key': idempotencyKey } },
              )
            }
            onSubmitted={(saved) => {
              const names = saved.approval?.pendingApprovers.map((person) => person.fullName) ?? []
              toast.success(
                saved.status === 'approved'
                  ? t('request.submittedApproved')
                  : names.length > 0
                    ? t('request.submitted', { names: names.join(', ') })
                    : t('request.submittedNoApprover'),
              )
              void invalidateApprovals(queryClient)
              void queryClient.invalidateQueries({
                predicate: (query) =>
                  typeof query.queryKey[0] === 'string' &&
                  query.queryKey[0].startsWith('/api/v1/me/leave'),
              })
              void navigate({
                to: '/$company/leave/requests/$requestId',
                params: { company: code, requestId: saved.id },
                replace: true,
              })
            }}
          />
        ))}
    </QueryStates>
  )
}
