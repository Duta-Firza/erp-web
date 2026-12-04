import {
  CalendarOffIcon,
  CircleAlertIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  CircleXIcon,
  ClockIcon,
  CrosshairIcon,
  FilePenLineIcon,
  LocateOffIcon,
  type LucideIcon,
  MapPinOffIcon,
  PartyPopperIcon,
  PlaneIcon,
  PlaneLandingIcon,
  TimerIcon,
  UserPenIcon,
  WifiOffIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type {
  AttendanceDay,
  AttendanceDayFlag,
  AttendanceDayLeave,
  AttendanceDayStatus,
} from '@/api/generated/model'
import { type Status, StatusBadge } from '@/components/status-badge'
import { cn } from '@/lib/utils'
import { asLeaveColor, LeaveColorDot } from '@/modules/leave/leave-parts'
import { formatTime, shortTime } from '../dates'
import { formatDuration } from '../schedules/schedule-format'
import { splitMinutes } from './month'

/*
 * How attendance days (ATT-07) read: status badges and calendar dots, durations ("152 j 30 m"),
 * the schedule line and the late or early-out badges. Shared by My attendance (ATT-08), the team
 * member views (ATT-09) and reports (ATT-10).
 */

const statusStyle: Record<AttendanceDayStatus, { tone: Status; icon: LucideIcon; dot: string }> = {
  present: { tone: 'success', icon: CircleCheckIcon, dot: 'bg-success' },
  open: { tone: 'info', icon: ClockIcon, dot: 'bg-primary' },
  incomplete: { tone: 'warning', icon: CircleAlertIcon, dot: 'bg-warning' },
  absent: { tone: 'danger', icon: CircleXIcon, dot: 'bg-destructive' },
  pending: { tone: 'neutral', icon: CircleDashedIcon, dot: 'border-2 border-input bg-transparent' },
  holiday: { tone: 'info', icon: PartyPopperIcon, dot: 'bg-info' },
  day_off: { tone: 'neutral', icon: CalendarOffIcon, dot: 'bg-muted-foreground/50' },
  on_leave: { tone: 'info', icon: PlaneIcon, dot: 'border-2 border-info bg-transparent' },
}

/** The statuses in the order the legend lists them. */
export const legendStatuses: readonly AttendanceDayStatus[] = [
  'present',
  'open',
  'incomplete',
  'absent',
  'pending',
  'on_leave',
  'holiday',
  'day_off',
]

/** The day's status with its colour, icon and words. */
export function DayStatusBadge({ status }: { status: AttendanceDayStatus }) {
  const { t } = useTranslation('attendance')
  const style = statusStyle[status]
  return (
    <StatusBadge status={style.tone} icon={style.icon}>
      {t(`days.status.${status}`)}
    </StatusBadge>
  )
}

/**
 * The calendar marker of a half day of leave (ATT-13): a half-filled ring beside the status dot
 * (decorative: the cell's name says it).
 */
export function HalfLeaveMarker({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-block size-2.5 shrink-0 rounded-full border-2 border-info bg-[linear-gradient(90deg,var(--color-info)_50%,transparent_50%)]',
        className,
      )}
    />
  )
}

/** Whether a day has half a day of leave (its status still comes from the clock events). */
export function isHalfLeave(leave: AttendanceDayLeave | null): leave is AttendanceDayLeave {
  return leave !== null && leave.portion !== 'full'
}

/** "Cuti tahunan" or "Cuti tahunan · setengah hari (pagi)": a day's leave in words (ATT-13). */
export function useLeaveWords(): (leave: AttendanceDayLeave) => string {
  const { t } = useTranslation('attendance')
  return (leave) =>
    leave.portion === 'full'
      ? leave.leaveTypeName
      : t('days.leave.halfOf', {
          type: leave.leaveTypeName,
          portion: t(`days.leave.portions.${leave.portion}`),
        })
}

/** "½ cuti" next to the status of a day with half a day of leave; nothing otherwise. */
export function HalfLeaveBadge({ leave }: { leave: AttendanceDayLeave | null }) {
  const { t } = useTranslation('attendance')
  if (!isHalfLeave(leave)) return null
  return (
    <StatusBadge status="info" icon={PlaneIcon}>
      {t('days.leave.half')}
    </StatusBadge>
  )
}

/** The leave type with its colour and, for half a day, the portion. */
export function DayLeaveLine({
  leave,
  className,
}: {
  leave: AttendanceDayLeave | null
  className?: string
}) {
  const words = useLeaveWords()
  if (!leave) return null
  return (
    <p className={cn('flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground', className)}>
      <LeaveColorDot color={asLeaveColor(leave.leaveTypeColor)} className="size-2.5" />
      <span className="min-w-0 text-pretty">{words(leave)}</span>
    </p>
  )
}

/** The calendar dot of a status (decorative: the cell's name says the status). */
export function StatusDot({
  status,
  className,
}: {
  status: AttendanceDayStatus
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-block size-2.5 shrink-0 rounded-full',
        statusStyle[status].dot,
        className,
      )}
    />
  )
}

/** "152 j 30 m", "8 j" or "45 m": worked time, in the UI language. */
export function useHoursMinutes(): (minutes: number) => string {
  const { t } = useTranslation('attendance')
  return (minutes) => {
    const { hours, minutes: rest } = splitMinutes(minutes)
    if (hours === 0) return t('days.duration.minutes', { minutes: rest })
    if (rest === 0) return t('days.duration.hours', { hours })
    return t('days.duration.hoursMinutes', { hours, minutes: rest })
  }
}

/** The plan of a day in words: "Jadwal 08:00–17:00", the flexible hours, "Libur: …" or a day off. */
export function useDayPlan(): (day: AttendanceDay) => string {
  const { t } = useTranslation('attendance')
  return (day) => {
    if (day.holiday) return t('today.holiday', { name: day.holiday.name })
    const entry = day.schedule?.day
    if (!entry?.working || !day.workingDay) return t('today.notWorkingDay')
    if (entry.start && entry.end) {
      return t('today.schedule', { start: shortTime(entry.start), end: shortTime(entry.end) })
    }
    const required = formatDuration(t, entry.requiredMinutes ?? 0)
    return t('today.flexibleSchedule', {
      hours: entry.latestStart
        ? t('schedules.flexibleDayLatest', { required, time: shortTime(entry.latestStart) })
        : required,
    })
  }
}

/** "08.02 – 17.05", "08.02 –" or "—": the first clock-in and last clock-out of a day. */
export function useInOut(): (day: AttendanceDay) => string {
  const { i18n } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'id'
  return (day) => {
    const time = (iso: string | null) => (iso ? formatTime(iso, language, day.timezone) : '')
    if (!day.firstInAt && !day.lastOutAt) return '—'
    return `${time(day.firstInAt)} – ${time(day.lastOutAt)}`.trim()
  }
}

/** "Terlambat 12 mnt", "Pulang cepat 30 mnt" and "Kurang 45 mnt" badges, when they apply. */
export function DayTimingBadges({
  day,
}: {
  day: Pick<AttendanceDay, 'lateMinutes' | 'earlyOutMinutes' | 'shortMinutes'>
}) {
  const { t } = useTranslation('attendance')
  return (
    <>
      {day.lateMinutes > 0 && (
        <StatusBadge status="warning" icon={TimerIcon}>
          {t('days.late', { minutes: day.lateMinutes })}
        </StatusBadge>
      )}
      {day.earlyOutMinutes > 0 && (
        <StatusBadge status="warning" icon={TimerIcon}>
          {t('days.earlyOut', { minutes: day.earlyOutMinutes })}
        </StatusBadge>
      )}
      {day.shortMinutes > 0 && (
        <StatusBadge status="warning" icon={TimerIcon}>
          {t('days.short', { minutes: day.shortMinutes })}
        </StatusBadge>
      )}
    </>
  )
}

const flagIcons: Record<AttendanceDayFlag, LucideIcon> = {
  outside_location: MapPinOffIcon,
  low_accuracy: CrosshairIcon,
  no_location: LocateOffIcon,
  offline: WifiOffIcon,
  manual: UserPenIcon,
  correction: FilePenLineIcon,
  clocked_on_leave: PlaneLandingIcon,
}

/** The day's flags as small icons with their names for screen readers and on hover. */
export function DayFlagIcons({ flags }: { flags: readonly AttendanceDayFlag[] }) {
  const { t } = useTranslation('attendance')
  if (flags.length === 0) return null
  return (
    <span className="inline-flex items-center gap-1.5 text-warning">
      {flags.map((flag) => {
        const Icon = flagIcons[flag]
        return (
          <span key={flag} title={t(`flags.${flag}`)} className="inline-flex">
            <Icon className="size-4" aria-hidden="true" />
            <span className="sr-only">{t(`flags.${flag}`)}</span>
          </span>
        )
      })}
    </span>
  )
}
