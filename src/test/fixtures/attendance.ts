/*
 * Attendance (ATT-03, ATT-04) for the MSW handlers and the Playwright API mock. Relative imports
 * only.
 */
import type { AttendanceEvent, AttendancePolicy, AttendanceToday } from '../../api/generated/model'

/** The policy defaults of ATT-03, as a company without its own row gets them. */
export function policyFixture(): AttendancePolicy {
  return {
    requireLocation: true,
    locationMode: 'flag',
    flaggedArrangements: ['office'],
    noteRequiredWhenFlagged: false,
    accuracyThresholdM: 100,
    clockInEarlyMinutes: 120,
    maxShiftHours: 16,
    allowOffline: true,
    offlineMaxAgeHours: 72,
    locationRetentionDays: 365,
    attendanceStartDate: '2026-11-02',
    clockOutReminderMinutes: 60,
    correctionWindowDays: 7,
    correctionMonthlyLimit: null,
    updatedAt: null,
  }
}

/** A clock event as the API returns it (DF, Jakarta), with the given fields. */
export function eventFixture(
  fields: Partial<AttendanceEvent> & Pick<AttendanceEvent, 'id' | 'kind' | 'occurredAt'>,
): AttendanceEvent {
  return {
    deviceTime: fields.occurredAt,
    localDate: fields.occurredAt.slice(0, 10),
    timezone: 'Asia/Jakarta',
    location: null,
    nearestLocation: null,
    distanceM: null,
    withinLocation: null,
    flags: [],
    source: 'online',
    note: null,
    device: { label: 'Chrome · Android', kind: 'mobile' },
    address: null,
    anonymizedAt: null,
    createdAt: fields.occurredAt,
    voided: false,
    voidedByCorrectionId: null,
    correctionId: null,
    correctionApprovedBy: null,
    ...fields,
  }
}

/**
 * The Today card of a DF employee on a working day under "Reguler", not clocked in, with the
 * policy defaults and consent given (override what a test needs).
 */
export function todayFixture(fields: Partial<AttendanceToday> = {}): AttendanceToday {
  const policy = policyFixture()
  return {
    serverTime: new Date().toISOString(),
    localDate: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date()),
    timezone: 'Asia/Jakarta',
    schedule: {
      id: '01938000-0000-7000-8000-0000000050a1',
      code: 'REG',
      name: 'Reguler',
      type: 'fixed',
      source: 'default',
      day: {
        working: true,
        start: '08:00',
        end: '17:00',
        requiredMinutes: null,
        latestStart: null,
      },
    },
    holiday: null,
    expectedToWork: true,
    state: 'not_clocked_in',
    openEvent: null,
    events: [],
    policy: {
      requireLocation: policy.requireLocation,
      accuracyThresholdM: policy.accuracyThresholdM,
      noteRequiredWhenFlagged: policy.noteRequiredWhenFlagged,
      locationMode: policy.locationMode,
      locationRetentionDays: policy.locationRetentionDays,
      allowOffline: policy.allowOffline,
      offlineMaxAgeHours: policy.offlineMaxAgeHours,
    },
    consent: { required: false, version: 1 },
    incompleteDays: [],
    leave: null,
    ...fields,
  }
}
