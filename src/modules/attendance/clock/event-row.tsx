import { LogInIcon, LogOutIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { AttendanceDayFlag, AttendanceEvent } from '@/api/generated/model'
import { type Status, StatusBadge } from '@/components/status-badge'
import { cn } from '@/lib/utils'
import { formatTime } from '../dates'
import { eventAddress, eventPlace } from './place'

/** The tone of each clock-event flag badge. */
export const flagStatus: Record<AttendanceDayFlag, Status> = {
  outside_location: 'warning',
  low_accuracy: 'warning',
  no_location: 'neutral',
  offline: 'info',
  manual: 'info',
  correction: 'info',
  clocked_on_leave: 'info',
}

/** A clock event's flags as badges with words. */
export function FlagBadges({ flags }: { flags: readonly AttendanceDayFlag[] }) {
  const { t } = useTranslation('attendance')
  if (flags.length === 0) return null
  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5">
      {flags.map((flag) => (
        <StatusBadge key={flag} status={flagStatus[flag]}>
          {t(`flags.${flag}`)}
        </StatusBadge>
      ))}
    </div>
  )
}

interface ClockEventRowProps {
  event: AttendanceEvent
  /** The attendance timezone the time is shown in. */
  timeZone: string
  /** Extra badges, for example "Menunggu dikirim" for a queued event. */
  badges?: ReactNode
}

/**
 * One clock event (Today card, day details): the time and kind, the place in words, the
 * accuracy, flag badges and the note. ATT-12: an event voided by a correction is struck through
 * with "Dibatalkan lewat koreksi"; an event a correction added has no place and names who approved
 * it.
 */
export function ClockEventRow({ event, timeZone, badges }: ClockEventRowProps) {
  const { t, i18n } = useTranslation('attendance')
  const language = i18n.resolvedLanguage ?? 'id'
  const Icon = event.kind === 'in' ? LogInIcon : LogOutIcon
  // A clock-out HR recorded (ATT-11) and a corrected event (ATT-12) have no location.
  const byHr = event.source === 'hr'
  const byCorrection = event.source === 'correction'
  const place = byHr ? undefined : byCorrection ? t('event.place') : eventPlace(t, event, language)
  const address = byHr || byCorrection ? undefined : eventAddress(event, language)
  return (
    <li className={cn('flex items-start gap-3 px-3 py-2.5', event.voided && 'bg-muted/50')}>
      <Icon className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            'text-sm font-medium',
            event.voided && 'text-muted-foreground line-through',
          )}
        >
          <span className="tabular-nums">{formatTime(event.occurredAt, language, timeZone)}</span> ·{' '}
          {t(`kinds.${event.kind}`)}
        </p>
        {event.voided && (
          <p className="text-sm font-medium text-muted-foreground">{t('event.voided')}</p>
        )}
        {byCorrection && event.correctionApprovedBy && (
          <p className="text-sm text-muted-foreground">
            {t('event.approvedBy', { name: event.correctionApprovedBy.fullName })}
          </p>
        )}
        {place && <p className="text-sm text-pretty text-muted-foreground">{place}</p>}
        {address && (
          <p className="text-sm text-pretty break-words text-muted-foreground">{address}</p>
        )}
        {event.location?.accuracyM != null && (
          <p className="text-xs text-muted-foreground tabular-nums">
            {t('today.gps.accuracy', { meters: event.location.accuracyM })}
          </p>
        )}
        {(event.flags.length > 0 || badges) && (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {badges}
            {event.flags.map((flag) => (
              <StatusBadge key={flag} status={flagStatus[flag]}>
                {t(`flags.${flag}`)}
              </StatusBadge>
            ))}
          </div>
        )}
        {event.note && (
          <p className="mt-1.5 text-sm text-pretty break-words">
            {byHr
              ? t('today.hrReason', { reason: event.note })
              : t('today.eventNote', { note: event.note })}
          </p>
        )}
      </div>
    </li>
  )
}

/**
 * The geocoding provider's attribution (ATT-05, ADR 0012), a fixed line wherever a geocoded
 * address is shown. The provider's own wording, not translated.
 */
export function GeocodingAttribution({ events }: { events: readonly AttendanceEvent[] }) {
  if (!events.some((event) => event.withinLocation === false && event.address)) return null
  return (
    <p className="text-xs text-muted-foreground">
      Powered by Geoapify · © OpenStreetMap contributors
    </p>
  )
}
