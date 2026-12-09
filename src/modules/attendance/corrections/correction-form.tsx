import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeftIcon, CircleAlertIcon, ClockAlertIcon, WifiOffIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  applyAttendanceCorrection,
  previewAttendanceCorrection,
  previewEmployeeAttendanceCorrection,
  submitAttendanceCorrection,
  useGetEmployeeAttendanceDay,
  useGetMyAttendanceDay,
} from '@/api/generated/endpoints/attendance/attendance'
import { useGetDirectoryProfile } from '@/api/generated/endpoints/directory/directory'
import type {
  AttendanceCorrectionChange,
  AttendanceCorrectionPreview,
  AttendanceDayDetail,
  ClockEventKind,
} from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { useActiveCompany } from '@/app/navigation'
import { EmptyState } from '@/components/empty-state'
import { FormField } from '@/components/form-field'
import { PageHeader } from '@/components/page-header'
import { QueryStates } from '@/components/query-states'
import { StickyActionBar } from '@/components/sticky-action-bar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { useDebouncedValue } from '@/lib/use-debounced-value'
import { useOnlineStatus } from '@/lib/use-online-status'
import { uuidv7 } from '@/lib/uuid'
import { pageHelp } from '@/modules/help/content/page-help'
import { AttachmentField } from '@/modules/leave/requests/request-parts'
import { todayIn, useCompanyTimezone } from '@/modules/people/dates'
import { formatLongDay } from '../dates'
import { CorrectionEditor } from './correction-editor'
import {
  BeforeAfter,
  type CorrectionDraft,
  type CorrectionRuleError,
  changesOf,
  emptyDraft,
  invalidateCorrections,
  REASON_MAX,
  REASON_MIN,
  ruleErrorsOf,
  useCorrectionErrorMessage,
} from './correction-parts'

const FORM_ID = 'attendance-correction-form'

/** `/$company/attendance/corrections/new`: the day, HR's employee, and a prefilled addition. */
export interface CorrectionFormSearch {
  date?: string
  /** HR applies a correction for this employee (ATT-12). */
  employeeId?: string
  /** A refused offline event (ATT-06): the clock event to add back. */
  add?: ClockEventKind
  time?: string
}

interface CorrectionFormPageProps {
  search: CorrectionFormSearch
  onSearchChange: (search: CorrectionFormSearch) => void
}

/** "Ajukan koreksi" for one's own day, or "Koreksi absensi" for HR with `employeeId`. */
export function CorrectionFormPage({ search, onSearchChange }: CorrectionFormPageProps) {
  return search.employeeId ? (
    <HrCorrectionForm
      key={`${search.employeeId}:${search.date ?? ''}`}
      employeeId={search.employeeId}
      search={search}
      onSearchChange={onSearchChange}
    />
  ) : (
    <SelfCorrectionForm key={search.date ?? ''} search={search} onSearchChange={onSearchChange} />
  )
}

function initialDraft(search: CorrectionFormSearch): CorrectionDraft {
  if (!search.add || !search.time || !/^\d{2}:\d{2}$/.test(search.time)) return emptyDraft
  return {
    edits: new Map(),
    additions: [{ key: uuidv7(), kind: search.add, time: search.time, nextDay: false }],
  }
}

/** The way back: My attendance on the day, or the employee's month for HR. */
function CorrectionBackLink({
  date,
  employeeId,
  name,
}: {
  date?: string
  employeeId?: string
  name?: string
}) {
  const { t } = useTranslation('attendance')
  const company = useActiveCompany()
  const code = company?.code.toLowerCase() ?? ''
  const search = date ? { month: date.slice(0, 7), day: date } : {}
  return (
    <Button variant="ghost" className="-ml-3 mb-2 text-muted-foreground" asChild>
      {employeeId ? (
        <Link
          to="/$company/attendance/team/$employeeId"
          params={{ company: code, employeeId }}
          search={search}
        >
          <ArrowLeftIcon aria-hidden="true" />
          {name ? t('corrections.backToTeam', { name }) : t('corrections.back')}
        </Link>
      ) : (
        <Link to="/$company/attendance" params={{ company: code }} search={search}>
          <ArrowLeftIcon aria-hidden="true" />
          {t('corrections.back')}
        </Link>
      )}
    </Button>
  )
}

interface DateFieldProps {
  value: string | undefined
  max: string
  onChange: (date: string) => void
}

function DateField({ value, max, onChange }: DateFieldProps) {
  const { t } = useTranslation('attendance')
  return (
    <FormField label={t('corrections.date')} description={t('corrections.dateHint')} required>
      <Input
        type="date"
        max={max}
        className="sm:max-w-48"
        value={value ?? ''}
        onChange={(event) => {
          if (event.target.value) onChange(event.target.value)
        }}
      />
    </FormField>
  )
}

interface TextFieldProps {
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
}

function LongTextField({ label, value, onChange, error }: TextFieldProps) {
  const { t } = useTranslation('attendance')
  return (
    <FormField
      label={label}
      description={t('corrections.reasonHint', {
        count: value.length,
        max: REASON_MAX,
        min: REASON_MIN,
      })}
      error={error}
      required
    >
      <Textarea
        rows={3}
        maxLength={REASON_MAX}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </FormField>
  )
}

function RuleErrors({ errors }: { errors: readonly CorrectionRuleError[] }) {
  const message = useCorrectionErrorMessage()
  if (errors.length === 0) return null
  return (
    <ul role="alert" className="grid gap-2">
      {errors.map((error, index) => (
        <li
          // biome-ignore lint/suspicious/noArrayIndexKey: a rule can repeat with other members
          key={index}
          className="flex items-start gap-2 rounded-lg bg-destructive/12 px-3 py-2.5 text-sm font-medium text-destructive"
        >
          <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {message(error)}
        </li>
      ))}
    </ul>
  )
}

function OfflineNotice() {
  const { t } = useTranslation('attendance')
  return (
    <p className="mb-4 flex items-start gap-2 rounded-lg bg-warning/12 px-3 py-2.5 text-sm font-medium text-warning">
      <WifiOffIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      {t('corrections.offline')}
    </p>
  )
}

/** The pending correction of the day, instead of a second one. */
function PendingCorrectionNotice({ correctionId }: { correctionId: string }) {
  const { t } = useTranslation('attendance')
  const company = useActiveCompany()
  return (
    <div className="grid gap-2 rounded-lg bg-warning/12 px-3 py-2.5 text-sm text-warning">
      <p className="flex items-start gap-2 font-medium">
        <ClockAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        {t('corrections.pendingExists')}
      </p>
      <Link
        to="/$company/attendance/corrections/$correctionId"
        params={{ company: company?.code.toLowerCase() ?? '', correctionId }}
        className="flex min-h-11 items-center font-medium underline underline-offset-4 lg:min-h-0"
      >
        {t('days.correction.view')}
      </Link>
    </div>
  )
}

const dayLoading = <Skeleton className="h-40 w-full rounded-xl" aria-busy="true" />

/** The day before and after the changes (ATT-12), or why there is none yet. */
function PreviewResult({
  changes,
  preview,
}: {
  changes: readonly AttendanceCorrectionChange[]
  preview: { data?: AttendanceCorrectionPreview; isFetching: boolean }
}) {
  const { t } = useTranslation('attendance')
  if (changes.length === 0) {
    return (
      <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
        {t('corrections.preview.empty')}
      </p>
    )
  }
  if (!preview.data) return <Skeleton className="h-32 w-full rounded-xl" aria-busy="true" />
  return (
    <div className="grid gap-2" aria-busy={preview.isFetching}>
      <BeforeAfter
        before={preview.data.before}
        after={preview.data.after}
        timeZone={preview.data.timezone}
        stacked
      />
    </div>
  )
}

/**
 * "Ajukan koreksi" (`/$company/attendance/corrections/new?date=`, ATT-12): the day (a picker when
 * missing), the day's events with "Ubah jam" and "Hapus", new events, the day before and after from
 * the preview, the reason and an optional attachment. Full screen with a sticky "Kirim koreksi" on
 * phones; two columns from 1024 px with the result sticky on the right.
 */
function SelfCorrectionForm({ search, onSearchChange }: CorrectionFormPageProps) {
  const { t } = useTranslation('attendance')
  const { t: tc } = useTranslation()
  const company = useActiveCompany()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const online = useOnlineStatus()
  const timezone = useCompanyTimezone()
  const today = todayIn(timezone)
  const date = search.date
  const [draft, setDraft] = useState(() => initialDraft(search))
  const [reason, setReason] = useState('')
  const [attachment, setAttachment] = useState<{ id: string; fileName: string } | null>(null)
  const [reasonError, setReasonError] = useState<string>()
  const [refusal, setRefusal] = useState<CorrectionRuleError[]>([])
  const [key] = useState(uuidv7)
  const [submitting, setSubmitting] = useState(false)
  const day = useGetMyAttendanceDay(date ?? '', { query: { enabled: Boolean(date), retry: false } })
  const detail = day.data
  const notEmployee = isApiProblem(day.error) && day.error.code === 'NOT_AN_EMPLOYEE'
  const changes = useMemo(
    () => changesOf(draft, (id) => detail?.events.find((event) => event.id === id)?.kind),
    [draft, detail],
  )
  const debounced = useDebouncedValue(changes, 300)
  const allowed = Boolean(detail?.canRequestCorrection)
  const preview = useQuery({
    queryKey: ['/api/v1/attendance/corrections/preview', date, debounced],
    queryFn: ({ signal }) =>
      previewAttendanceCorrection({ date: date ?? '', changes: debounced }, { signal }),
    enabled: Boolean(date) && allowed && online && debounced.length > 0,
    placeholderData: keepPreviousData,
  })
  const previewErrors = changes.length > 0 ? (preview.data?.errors ?? []) : []
  const setDraftAndClear = (next: CorrectionDraft) => {
    setRefusal([])
    setDraft(next)
  }

  const send = async () => {
    if (!date || changes.length === 0) return
    if (reason.trim().length < REASON_MIN) {
      setReasonError(t('corrections.reasonTooShort', { min: REASON_MIN }))
      return
    }
    setSubmitting(true)
    try {
      const saved = await submitAttendanceCorrection(
        { date, changes, reason: reason.trim(), attachmentFileId: attachment?.id ?? null },
        { headers: { 'Idempotency-Key': key } },
      )
      const names = saved.approval?.pendingApprovers.map((person) => person.fullName) ?? []
      toast.success(
        saved.status === 'approved'
          ? t('corrections.submittedApproved')
          : names.length > 0
            ? t('corrections.submitted', { names: names.join(', ') })
            : t('corrections.submittedNoApprover'),
      )
      void invalidateCorrections(queryClient)
      void navigate({
        to: '/$company/attendance/corrections/$correctionId',
        params: { company: company?.code.toLowerCase() ?? '', correctionId: saved.id },
        replace: true,
      })
    } catch (error) {
      const rules = ruleErrorsOf(error)
      if (rules.length > 0) setRefusal(rules)
      else toast.error(problemMessage(tc, error))
    } finally {
      setSubmitting(false)
    }
  }

  const header = (
    <>
      <CorrectionBackLink date={date} />
      <PageHeader
        help={pageHelp.attendanceCorrection}
        title={t('corrections.newTitle')}
        description={t('corrections.newDescription')}
      />
      {!online && <OfflineNotice />}
    </>
  )
  if (notEmployee) {
    return (
      <>
        {header}
        <EmptyState
          illustration="thinking"
          illustrationSize="sm"
          title={t('days.notAnEmployee')}
          description={t('days.notAnEmployeeHint')}
        />
      </>
    )
  }

  const result = <PreviewResult changes={changes} preview={preview} />

  return (
    <>
      {header}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <form
          id={FORM_ID}
          noValidate
          className="grid min-w-0 gap-6"
          onSubmit={(event) => {
            event.preventDefault()
            void send()
          }}
        >
          <DateField value={date} max={today} onChange={(next) => onSearchChange({ date: next })} />
          {!date ? (
            <p className="text-sm text-muted-foreground">{t('corrections.chooseDate')}</p>
          ) : (
            <QueryStates query={day} loading={dayLoading}>
              {detail &&
                (!allowed ? (
                  detail.correction?.status === 'pending' ? (
                    <PendingCorrectionNotice correctionId={detail.correction.id} />
                  ) : (
                    <p className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2.5 text-sm font-medium">
                      <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                      {t('corrections.notAllowed')}
                    </p>
                  )
                ) : (
                  <>
                    <CorrectionEditor
                      events={detail.events}
                      timeZone={detail.day.timezone}
                      draft={draft}
                      onDraftChange={setDraftAndClear}
                      disabled={submitting}
                    />
                    <section
                      aria-label={t('corrections.preview.title')}
                      className="grid gap-2 lg:hidden"
                    >
                      <h2 className="text-sm font-semibold">{t('corrections.preview.title')}</h2>
                      {result}
                    </section>
                    <RuleErrors errors={refusal.length > 0 ? refusal : previewErrors} />
                    <LongTextField
                      label={t('corrections.reason')}
                      value={reason}
                      onChange={(value) => {
                        setReason(value)
                        setReasonError(undefined)
                      }}
                      error={reasonError}
                    />
                    <AttachmentField value={attachment} onChange={setAttachment} required={false} />
                    <StickyActionBar>
                      <Button
                        type="submit"
                        form={FORM_ID}
                        disabled={
                          !online || submitting || changes.length === 0 || previewErrors.length > 0
                        }
                      >
                        {submitting ? tc('actions.saving') : t('corrections.submit')}
                      </Button>
                    </StickyActionBar>
                  </>
                ))}
            </QueryStates>
          )}
        </form>
        {allowed && (
          <aside
            aria-label={t('corrections.preview.title')}
            className="hidden min-w-0 gap-2 lg:sticky lg:top-(--sticky-top) lg:grid"
          >
            <h2 className="text-sm font-semibold">{t('corrections.preview.title')}</h2>
            {result}
          </aside>
        )}
      </div>
    </>
  )
}

interface HrCorrectionFormProps extends CorrectionFormPageProps {
  employeeId: string
}

/**
 * "Koreksi absensi" by HR (ATT-12, `attendance.event.manage`): the same changes for an employee's
 * day, with a required "Catatan HR". It applies at once, without approval, so there is no preview:
 * the day is computed again after it applies.
 */
function HrCorrectionForm({ employeeId, search, onSearchChange }: HrCorrectionFormProps) {
  const { t, i18n } = useTranslation('attendance')
  const { t: tc } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'id'
  const company = useActiveCompany()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const online = useOnlineStatus()
  const timezone = useCompanyTimezone()
  const today = todayIn(timezone)
  const date = search.date
  const profile = useGetDirectoryProfile(employeeId, { query: { retry: false } })
  const name = profile.data?.fullName ?? ''
  const day = useGetEmployeeAttendanceDay(employeeId, date ?? '', {
    query: { enabled: Boolean(date), retry: false },
  })
  const detail: AttendanceDayDetail | undefined = day.data
  const [draft, setDraft] = useState(() => initialDraft(search))
  const [note, setNote] = useState('')
  const [noteError, setNoteError] = useState<string>()
  const [refusal, setRefusal] = useState<CorrectionRuleError[]>([])
  const [key] = useState(uuidv7)
  const [submitting, setSubmitting] = useState(false)
  const changes = useMemo(
    () => changesOf(draft, (id) => detail?.events.find((event) => event.id === id)?.kind),
    [draft, detail],
  )
  const debounced = useDebouncedValue(changes, 300)
  // The HR rules: any day of the employment up to today, while a correction may be pending.
  const preview = useQuery({
    queryKey: ['/api/v1/attendance/employees/corrections/preview', employeeId, date, debounced],
    queryFn: ({ signal }) =>
      previewEmployeeAttendanceCorrection(
        employeeId,
        date ?? '',
        { changes: debounced },
        { signal },
      ),
    enabled: Boolean(date) && Boolean(detail) && online && debounced.length > 0,
    placeholderData: keepPreviousData,
  })
  const previewErrors = changes.length > 0 ? (preview.data?.errors ?? []) : []
  const result = <PreviewResult changes={changes} preview={preview} />

  const send = async () => {
    if (!date || changes.length === 0) return
    if (note.trim().length < REASON_MIN) {
      setNoteError(t('corrections.hrNoteTooShort', { min: REASON_MIN }))
      return
    }
    setSubmitting(true)
    try {
      await applyAttendanceCorrection(
        employeeId,
        date,
        { changes, hrNote: note.trim() },
        { headers: { 'Idempotency-Key': key } },
      )
      toast.success(t('corrections.applied', { name }))
      void invalidateCorrections(queryClient)
      void navigate({
        to: '/$company/attendance/team/$employeeId',
        params: { company: company?.code.toLowerCase() ?? '', employeeId },
        search: { month: date.slice(0, 7), day: date },
        replace: true,
      })
    } catch (error) {
      const rules = ruleErrorsOf(error)
      if (rules.length > 0) setRefusal(rules)
      else toast.error(problemMessage(tc, error))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <CorrectionBackLink date={date} employeeId={employeeId} name={name || undefined} />
      <PageHeader
        help={pageHelp.attendanceCorrection}
        title={t('days.correction.hrOpen')}
        description={[
          name && t('corrections.hrDescription', { name }),
          date && formatLongDay(date, language),
        ]
          .filter(Boolean)
          .join(' · ')}
      />
      {!online && <OfflineNotice />}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <form
          id={FORM_ID}
          noValidate
          className="grid min-w-0 gap-6"
          onSubmit={(event) => {
            event.preventDefault()
            void send()
          }}
        >
          <DateField
            value={date}
            max={today}
            onChange={(next) => onSearchChange({ employeeId, date: next })}
          />
          {!date ? (
            <p className="text-sm text-muted-foreground">{t('corrections.chooseDate')}</p>
          ) : (
            <QueryStates query={day} loading={dayLoading}>
              {detail && (
                <>
                  {detail.correction?.status === 'pending' && (
                    <PendingCorrectionNotice correctionId={detail.correction.id} />
                  )}
                  <CorrectionEditor
                    events={detail.events}
                    timeZone={detail.day.timezone}
                    draft={draft}
                    onDraftChange={(next) => {
                      setRefusal([])
                      setDraft(next)
                    }}
                    disabled={submitting}
                  />
                  <section
                    aria-label={t('corrections.preview.title')}
                    className="grid gap-2 lg:hidden"
                  >
                    <h2 className="text-sm font-semibold">{t('corrections.preview.title')}</h2>
                    {result}
                  </section>
                  <RuleErrors errors={refusal.length > 0 ? refusal : previewErrors} />
                  <LongTextField
                    label={t('corrections.hrNote')}
                    value={note}
                    onChange={(value) => {
                      setNote(value)
                      setNoteError(undefined)
                    }}
                    error={noteError}
                  />
                  <StickyActionBar>
                    <Button
                      type="submit"
                      form={FORM_ID}
                      disabled={
                        !online || submitting || changes.length === 0 || previewErrors.length > 0
                      }
                    >
                      {submitting ? tc('actions.saving') : t('corrections.apply')}
                    </Button>
                  </StickyActionBar>
                </>
              )}
            </QueryStates>
          )}
        </form>
        {date && detail && (
          <aside
            aria-label={t('corrections.preview.title')}
            className="hidden min-w-0 gap-2 lg:sticky lg:top-(--sticky-top) lg:grid"
          >
            <h2 className="text-sm font-semibold">{t('corrections.preview.title')}</h2>
            {result}
          </aside>
        )}
      </div>
    </>
  )
}
