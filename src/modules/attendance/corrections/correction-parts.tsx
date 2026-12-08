import type { QueryClient } from '@tanstack/react-query'
import { LogInIcon, LogOutIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type {
  AttendanceCorrectionChange,
  AttendanceCorrectionDay,
  AttendanceCorrectionStatus,
  ClockEventKind,
} from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { type Status, StatusBadge } from '@/components/status-badge'
import { cn } from '@/lib/utils'
import { formatDay } from '@/modules/people/dates'
import { formatTime } from '../dates'
import { DayStatusBadge, useHoursMinutes } from '../days/day-parts'

/*
 * Attendance corrections (ATT-12): the status badge, the error messages, the day before and after,
 * and the draft of changes the form builds.
 */

/** At most this many changes in one correction; "Ubah jam" counts as two (a void and an add). */
export const MAX_CHANGES = 6
export const REASON_MIN = 10
export const REASON_MAX = 500

const statusTone: Record<AttendanceCorrectionStatus, Status> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
}

export function CorrectionStatusBadge({ status }: { status: AttendanceCorrectionStatus }) {
  const { t } = useTranslation('attendance')
  return <StatusBadge status={statusTone[status]}>{t(`corrections.status.${status}`)}</StatusBadge>
}

/** A rule a correction breaks, from the preview's `errors[]` or a refused submission. */
export interface CorrectionRuleError {
  code: string
  [member: string]: unknown
}

const sequenceProblems = [
  'alternation',
  'shift_too_long',
  'in_future',
  'overlaps_adjacent_day',
  'daily_limit',
] as const
type SequenceProblem = (typeof sequenceProblems)[number]

function isSequenceProblem(value: unknown): value is SequenceProblem {
  return sequenceProblems.some((problem) => problem === value)
}

/** The rules a refused submission broke: one per `errors[]` entry, else the problem itself. */
export function ruleErrorsOf(error: unknown): CorrectionRuleError[] {
  if (!isApiProblem(error) || !error.code.startsWith('CORRECTION_')) return []
  const body = (error.body ?? {}) as { errors?: unknown }
  const entries = Array.isArray(body.errors)
    ? body.errors.flatMap((entry): CorrectionRuleError[] =>
        typeof entry === 'object' && entry !== null
          ? [{ ...(entry as Record<string, unknown>), code: error.code }]
          : [],
      )
    : []
  return entries.length > 0
    ? entries
    : [{ ...(error.body as Record<string, unknown> | undefined), code: error.code }]
}

/** The words for a rule a correction breaks ("Urutan absen harus masuk, pulang, …"). */
export function useCorrectionErrorMessage(): (error: CorrectionRuleError) => string {
  const { t, i18n } = useTranslation('attendance')
  const { t: tc } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'id'
  return (error) => {
    switch (error.code) {
      case 'CORRECTION_DATE_OUT_OF_WINDOW':
        return typeof error.earliestDate === 'string'
          ? t('corrections.errors.CORRECTION_DATE_OUT_OF_WINDOW', {
              date: formatDay(error.earliestDate, language),
            })
          : t('corrections.errors.CORRECTION_DATE_OUT_OF_WINDOW_plain')
      case 'CORRECTION_LIMIT_REACHED':
        return t('corrections.errors.CORRECTION_LIMIT_REACHED', {
          limit: typeof error.limit === 'number' ? error.limit : '',
        })
      case 'CORRECTION_PENDING_EXISTS':
      case 'CORRECTION_NO_CHANGES':
      case 'CORRECTION_EVENT_INVALID':
        return t(`corrections.errors.${error.code}`)
      case 'CORRECTION_SEQUENCE_INVALID':
        return isSequenceProblem(error.problem)
          ? t(`corrections.errors.sequence.${error.problem}`)
          : t('corrections.errors.sequence.other')
      default:
        return problemMessage(tc, undefined)
    }
  }
}

/** One event of the day in the form's draft: unchanged, removed, or moved to another time. */
export type EventEdit = { kind: 'void' } | { kind: 'time'; time: string }

/** A clock event the correction adds. */
export interface Addition {
  key: string
  kind: ClockEventKind
  /** `HH:mm`, local to the corrected day. */
  time: string
  nextDay: boolean
}

export interface CorrectionDraft {
  /** By event ID. */
  edits: ReadonlyMap<string, EventEdit>
  additions: readonly Addition[]
}

export const emptyDraft: CorrectionDraft = { edits: new Map(), additions: [] }

/**
 * The API's changes for a draft: a removal is a void, "Ubah jam" a void and an addition of the
 * same kind, then the new events.
 */
export function changesOf(
  draft: CorrectionDraft,
  kindOf: (eventId: string) => ClockEventKind | undefined,
): AttendanceCorrectionChange[] {
  const changes: AttendanceCorrectionChange[] = []
  for (const [eventId, edit] of draft.edits) {
    changes.push({ action: 'void', eventId })
    const kind = kindOf(eventId)
    if (edit.kind === 'time' && kind) {
      changes.push({ action: 'add', kind, time: edit.time, nextDay: false })
    }
  }
  for (const addition of draft.additions) {
    changes.push({
      action: 'add',
      kind: addition.kind,
      time: addition.time,
      nextDay: addition.kind === 'out' && addition.nextDay,
    })
  }
  return changes
}

/** `YYYY-MM-DD` and `HH:mm` of an instant in a timezone (a refused offline event's own day). */
export function localParts(instant: Date, timeZone: string): { date: string; time: string } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(instant)
      .map((part) => [part.type, part.value]),
  )
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
  }
}

/** After a correction is sent, applied or withdrawn: corrections, days, and approvals. */
export function invalidateCorrections(queryClient: QueryClient): Promise<void> {
  return queryClient.invalidateQueries({
    predicate: (query) => {
      const [url] = query.queryKey
      return (
        typeof url === 'string' &&
        (url.startsWith('/api/v1/attendance/') ||
          url.startsWith('/api/v1/me/attendance/') ||
          url.startsWith('/api/v1/approvals') ||
          url.startsWith('/api/v1/me/approvals'))
      )
    },
  })
}

interface CorrectionDayCardProps {
  label: string
  day: AttendanceCorrectionDay
  timeZone: string
  /** The "after" side is highlighted. */
  emphasis?: boolean
}

/**
 * One side of a correction (ATT-12): the status, worked time and lateness of the day, and its
 * events, with voided ones struck through and added ones marked "Baru".
 */
export function CorrectionDayCard({ label, day, timeZone, emphasis }: CorrectionDayCardProps) {
  const { t, i18n } = useTranslation('attendance')
  const language = i18n.resolvedLanguage ?? 'id'
  const hours = useHoursMinutes()
  return (
    <section
      aria-label={label}
      className={cn(
        'grid min-w-0 content-start gap-3 rounded-xl border p-3',
        emphasis && 'border-primary/40 bg-primary/4',
      )}
    >
      <h3 className="text-sm font-semibold">{label}</h3>
      <div className="flex flex-wrap items-center gap-1.5 text-sm">
        {day.status ? (
          <DayStatusBadge status={day.status} />
        ) : (
          <StatusBadge status="neutral">{t('corrections.preview.noStatus')}</StatusBadge>
        )}
        <span className="text-muted-foreground tabular-nums">
          {day.workedMinutes > 0 ? hours(day.workedMinutes) : '—'}
        </span>
        {day.lateMinutes > 0 && (
          <StatusBadge status="warning">
            {t('corrections.preview.late', { minutes: day.lateMinutes })}
          </StatusBadge>
        )}
      </div>
      {day.events.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('corrections.noEvents')}</p>
      ) : (
        <ol className="grid gap-1.5">
          {day.events.map((event, index) => {
            const Icon = event.kind === 'in' ? LogInIcon : LogOutIcon
            return (
              <li
                key={event.id ?? `added-${index}`}
                className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm"
              >
                <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span
                  className={cn(
                    'tabular-nums',
                    event.change === 'void' && 'text-muted-foreground line-through',
                  )}
                >
                  {t('corrections.eventLine', {
                    time: formatTime(event.occurredAt, language, timeZone),
                    kind: t(`kinds.${event.kind}`),
                  })}
                </span>
                {event.change === 'void' && (
                  <StatusBadge status="neutral">{t('corrections.changes.void')}</StatusBadge>
                )}
                {event.change === 'add' && (
                  <StatusBadge status="success">{t('corrections.changes.add')}</StatusBadge>
                )}
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}

/** The day before and after a correction: side by side from 640 px, unless `stacked`. */
export function BeforeAfter({
  before,
  after,
  timeZone,
  stacked = false,
}: {
  before: AttendanceCorrectionDay
  after: AttendanceCorrectionDay
  timeZone: string
  /** One above the other (a narrow side column). */
  stacked?: boolean
}) {
  const { t } = useTranslation('attendance')
  return (
    <div className={cn('grid min-w-0 gap-3', !stacked && 'sm:grid-cols-2')}>
      <CorrectionDayCard label={t('corrections.preview.before')} day={before} timeZone={timeZone} />
      <CorrectionDayCard
        label={t('corrections.preview.after')}
        day={after}
        timeZone={timeZone}
        emphasis
      />
    </div>
  )
}
