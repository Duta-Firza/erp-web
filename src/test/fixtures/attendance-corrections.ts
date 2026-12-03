/*
 * Attendance corrections (ATT-12) for the MSW handlers and the Playwright API mock: the preview
 * computed from the day fixtures, and corrections of Dewi (DF) waiting for Siti. Relative imports
 * only.
 */
import type {
  AttendanceCorrection,
  AttendanceCorrectionChange,
  AttendanceCorrectionChangeView,
  AttendanceCorrectionDay,
  AttendanceCorrectionDetail,
  AttendanceCorrectionPreview,
  AttendanceCorrectionPreviewErrorsItem,
  AttendanceDayDetail,
  AttendanceEvent,
} from '../../api/generated/model'
import { withCorrection } from './attendance-days'
import { employeeIds } from './employees'
import { ids } from './index'

export const correctionIds = {
  dewiPending: '01938000-0000-7000-8000-00000000c001',
  dewiApproval: '01938000-0000-7000-8000-00000000a011',
} as const

/** `HH:mm` in Jakarta (UTC+7). */
function jakartaTime(iso: string): string {
  const date = new Date(Date.parse(iso) + 7 * 3600_000)
  return `${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}`
}

function sideOf(detail: AttendanceDayDetail, events: AttendanceCorrectionDay['events']) {
  return {
    events,
    status: detail.day.status,
    workedMinutes: detail.day.workedMinutes,
    lateMinutes: detail.day.lateMinutes,
  }
}

/**
 * The day before and after a set of changes, as `POST /attendance/corrections/preview` answers:
 * voided events marked `void`, added ones `add` (no ID yet), and the rules the result breaks
 * (alternation, a time in the future, no changes, an unknown event).
 */
export function correctionPreviewOf(
  detail: AttendanceDayDetail,
  changes: readonly AttendanceCorrectionChange[],
  today: string,
  now = new Date(),
): AttendanceCorrectionPreview {
  const active = detail.events.filter((event) => !event.voided)
  const before = sideOf(
    detail,
    active.map((event) => ({
      id: event.id,
      kind: event.kind,
      occurredAt: event.occurredAt,
      source: event.source,
      change: 'none' as const,
    })),
  )
  const errors: AttendanceCorrectionPreviewErrorsItem[] = []
  if (changes.length === 0) errors.push({ code: 'CORRECTION_NO_CHANGES' })
  for (const change of changes) {
    if (change.action === 'void' && !active.some((event) => event.id === change.eventId)) {
      errors.push({ code: 'CORRECTION_EVENT_INVALID', eventId: change.eventId })
    }
  }
  const corrected = withCorrection(
    detail,
    { id: '01938000-0000-7000-8000-00000000ffff', status: 'approved', changes, approvedBy: null },
    today,
  )
  const afterEvents = corrected.events
    .filter((event) => !event.voided || event.voidedByCorrectionId)
    .map((event) => ({
      id: event.correctionId ? null : event.id,
      kind: event.kind,
      occurredAt: event.occurredAt,
      source: event.source,
      change: event.correctionId
        ? ('add' as const)
        : event.voided
          ? ('void' as const)
          : ('none' as const),
    }))
  const resulting = corrected.events.filter((event) => !event.voided)
  if (resulting.some((event, index) => event.kind !== (index % 2 === 0 ? 'in' : 'out'))) {
    errors.push({ code: 'CORRECTION_SEQUENCE_INVALID', problem: 'alternation' })
  }
  if (resulting.some((event) => Date.parse(event.occurredAt) > now.getTime())) {
    errors.push({ code: 'CORRECTION_SEQUENCE_INVALID', problem: 'in_future' })
  }
  return {
    date: detail.day.date,
    timezone: detail.day.timezone,
    before,
    after: sideOf(corrected, afterEvents),
    errors,
  }
}

/** The changes as the API shows them, with the voided event for "Masuk 08:47 → 08:00". */
export function changeViewsOf(
  changes: readonly AttendanceCorrectionChange[],
  events: readonly AttendanceEvent[],
): AttendanceCorrectionChangeView[] {
  return changes.map((change) => {
    if (change.action === 'add') {
      return {
        action: 'add',
        kind: change.kind,
        time: change.time,
        nextDay: change.nextDay ?? false,
      }
    }
    const event = events.find((candidate) => candidate.id === change.eventId)
    return {
      action: 'void',
      eventId: change.eventId,
      event: event ? { kind: event.kind, occurredAt: event.occurredAt } : null,
    }
  })
}

/** "+ Pulang 17:00 · Masuk 08:12 → 08:00", as the API words it in Indonesian. */
export function changeSummaryOf(
  changes: readonly AttendanceCorrectionChange[],
  events: readonly AttendanceEvent[],
): string {
  const kind = (value: 'in' | 'out') => (value === 'in' ? 'Masuk' : 'Pulang')
  const parts: string[] = []
  const used = new Set<number>()
  changes.forEach((change, index) => {
    if (used.has(index) || change.action !== 'void') return
    const event = events.find((candidate) => candidate.id === change.eventId)
    const next = changes[index + 1]
    if (event && next?.action === 'add' && next.kind === event.kind) {
      parts.push(`${kind(event.kind)} ${jakartaTime(event.occurredAt)} → ${next.time}`)
      used.add(index + 1)
    } else if (event) {
      parts.push(`− ${kind(event.kind)} ${jakartaTime(event.occurredAt)}`)
    }
    used.add(index)
  })
  changes.forEach((change, index) => {
    if (!used.has(index) && change.action === 'add')
      parts.push(`+ ${kind(change.kind)} ${change.time}`)
  })
  return parts.join(' · ')
}

/** Dewi's correction of a day, waiting for Siti (one step), unless the fields say otherwise. */
export function correctionDetailFixture(
  detail: AttendanceDayDetail,
  changes: readonly AttendanceCorrectionChange[],
  today: string,
  fields: Partial<AttendanceCorrectionDetail> = {},
): AttendanceCorrectionDetail {
  const preview = correctionPreviewOf(detail, changes, today)
  const id = fields.id ?? correctionIds.dewiPending
  return {
    id,
    employee: { id: employeeIds.dewi, employeeNo: 'DF-003', fullName: 'Dewi Lestari' },
    date: detail.day.date,
    timezone: detail.day.timezone,
    changes: changeViewsOf(changes, detail.events),
    changeSummary: changeSummaryOf(changes, detail.events),
    reason: 'Lupa absen pulang karena rapat dengan klien sampai sore.',
    attachment: null,
    status: 'pending',
    origin: 'self',
    approval: {
      id: correctionIds.dewiApproval,
      requestType: 'attendance_correction',
      requestId: id,
      status: 'pending',
      currentStep: 1,
      totalSteps: 1,
      needsAssignment: false,
      pendingApprovers: [{ userId: ids.companyAdmin, fullName: 'Siti Rahma' }],
    },
    createdAt: new Date().toISOString(),
    decidedAt: null,
    decidedBy: null,
    decisionNote: null,
    appliedAt: null,
    cancelledAt: null,
    before: preview.before,
    after: preview.after,
    can: { withdraw: true },
    ...fields,
  }
}

/** A list row of a correction detail. */
export function correctionListItemOf(detail: AttendanceCorrectionDetail): AttendanceCorrection {
  const { before: _before, after: _after, can: _can, ...item } = detail
  return item
}
