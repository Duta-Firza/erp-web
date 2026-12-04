/*
 * "Cuti saya" (LEV-06) and the team leave calendar (LEV-07) for the MSW handlers and the
 * Playwright API mock: Dewi's annual leave balance (7 days available, 2 pending), her requests,
 * the untracked days she used, and calendar entries. Relative imports only.
 */
import type {
  LeaveBalance,
  LeaveCalendar,
  LeaveCalendarDaysItemEntriesItem,
  LeaveRequest,
  LeaveRequestDetail,
  LeaveTypeRef,
  MyLeaveUsage,
} from '../../api/generated/model'
import { employeeIds } from './employees'
import { leaveTypeIds } from './leave'

export const annualRef: LeaveTypeRef = {
  id: leaveTypeIds.annual,
  code: 'ANNUAL',
  name: 'Cuti tahunan',
  color: 'blue',
  category: 'annual',
}

export const sickRef: LeaveTypeRef = {
  id: leaveTypeIds.sick,
  code: 'SICK',
  name: 'Sakit',
  color: 'red',
  category: 'sick',
}

/**
 * Dewi's annual leave in the calendar leave year of `today`: 12 days granted and 3 carried over,
 * 4 used and 2 scheduled, 2 pending: a balance of 9 and 7 available.
 */
export function annualBalanceFixture(
  today: string,
  fields: Partial<LeaveBalance> = {},
): LeaveBalance {
  const year = today.slice(0, 4)
  return {
    leaveType: annualRef,
    period: { start: `${year}-01-01`, end: `${year}-12-31` },
    entitled: 12,
    carriedIn: 3,
    carriedOut: 0,
    carriedExpiresOn: `${year}-06-30`,
    expiringDays: 0,
    used: 4,
    scheduled: 2,
    pending: 2,
    adjusted: 0,
    expired: 0,
    balance: 9,
    available: 7,
    eligibleFrom: '2025-07-01',
    nextGrant: { date: `${Number(year) + 1}-01-01`, days: 12 },
    nextPeriodScheduled: 0,
    ...fields,
  }
}

/** A list row of a leave request detail. */
export function leaveRequestOf(detail: LeaveRequestDetail): LeaveRequest {
  const {
    days: _days,
    periods: _periods,
    can: _can,
    cancellation: _cancellation,
    ...request
  } = detail
  return request
}

/** The untracked days used in the leave year of `today`: one day of sick leave. */
export function usageFixture(today: string): MyLeaveUsage {
  const year = today.slice(0, 4)
  return {
    period: { start: `${year}-01-01`, end: `${year}-12-31` },
    types: [{ leaveType: sickRef, days: 1 }],
  }
}

export interface CalendarLeave {
  employeeId: string
  fullName: string
  positionTitle: string | null
  date: string
  leaveType: LeaveTypeRef
  portion: LeaveCalendarDaysItemEntriesItem['portion']
  status: LeaveCalendarDaysItemEntriesItem['status']
  requestId: string
  /** The viewer may open the request (an approver of it, or HR). */
  canOpen?: boolean
}

/** `GET /leave/calendar` from a list of leave days, for the people in scope. */
export function leaveCalendarFixture(
  leaves: readonly CalendarLeave[],
  from: string,
  to: string,
  options: {
    scope: LeaveCalendar['scope']
    employeeIds: readonly string[]
    includePending?: boolean
    leaveTypeId?: string
    holidays?: LeaveCalendar['holidays']
    /** Whether the viewer may open each entry's request; else the entry's own `canOpen`. */
    canOpen?: (leave: CalendarLeave) => boolean
  },
): LeaveCalendar {
  const days = new Map<string, LeaveCalendarDaysItemEntriesItem[]>()
  for (const leave of leaves) {
    if (leave.date < from || leave.date > to) continue
    if (!options.employeeIds.includes(leave.employeeId)) continue
    if (options.includePending === false && leave.status === 'pending') continue
    if (options.leaveTypeId && leave.leaveType.id !== options.leaveTypeId) continue
    const entries = days.get(leave.date) ?? []
    entries.push({
      employee: {
        id: leave.employeeId,
        fullName: leave.fullName,
        avatarUrl: null,
        positionTitle: leave.positionTitle,
      },
      leaveType: {
        id: leave.leaveType.id,
        name: leave.leaveType.name,
        color: leave.leaveType.color,
      },
      portion: leave.portion,
      status: leave.status,
      requestId: leave.requestId,
      canOpen: options.canOpen?.(leave) ?? leave.canOpen ?? false,
    })
    days.set(leave.date, entries)
  }
  return {
    from,
    to,
    scope: options.scope,
    holidays: (options.holidays ?? []).filter((day) => day.date >= from && day.date <= to),
    days: [...days]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, entries]) => ({ date, entries })),
  }
}

/** Dewi's approved annual leave on a date, as the calendar lists it. */
export function dewiOnLeave(date: string, fields: Partial<CalendarLeave> = {}): CalendarLeave {
  return {
    employeeId: employeeIds.dewi,
    fullName: 'Dewi Lestari',
    positionTitle: 'Staf Akuntansi',
    date,
    leaveType: annualRef,
    portion: 'full',
    status: 'approved',
    requestId: '01938000-0000-7000-8000-00000000b201',
    ...fields,
  }
}

/** Siti's pending half day (morning) on a date. */
export function sitiHalfDay(date: string, fields: Partial<CalendarLeave> = {}): CalendarLeave {
  return {
    employeeId: employeeIds.siti,
    fullName: 'Siti Rahma',
    positionTitle: 'Manajer HR',
    date,
    leaveType: annualRef,
    portion: 'first_half',
    status: 'pending',
    requestId: '01938000-0000-7000-8000-00000000b301',
    ...fields,
  }
}
