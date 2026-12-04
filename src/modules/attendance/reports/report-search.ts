import {
  AttendanceDayStatus,
  AttendanceEventFlag,
  type AttendanceReportView,
  EmploymentType,
  WorkArrangement,
} from '@/api/generated/model'
import { isDay } from '@/modules/people/dates'

/** The URL state of "Laporan" (ATT-10). */
export interface ReportsSearch {
  /** The summary ("Rekap") when missing. */
  view?: 'daily' | 'events'
  /** The period, `YYYY-MM-DD`; this month when missing. */
  from?: string
  to?: string
  departmentId?: string
  workLocationId?: string
  type?: EmploymentType
  arrangement?: WorkArrangement
  /** The daily view's day status. */
  status?: AttendanceDayStatus
  /** The events view's flags, comma-separated: events with any of them. */
  flags?: string
  /** The events view also lists events voided by a correction (ATT-12). */
  voided?: true
  q?: string
}

/** The summary covers at most three calendar months; the daily and events views 31 days. */
export const MAX_RECAP_MONTHS = 3
export const MAX_DETAIL_DAYS = 31
/** Rows per page on screen. */
export const REPORT_PAGE_SIZE = 50

function oneOf<T extends string>(values: Record<string, T>, value: unknown): value is T {
  return Object.values(values).some((option) => option === value)
}

function text(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== ''
}

/** Reads the search from the URL, dropping anything unknown. */
export function parseReportsSearch(search: Record<string, unknown>): ReportsSearch {
  const flags = text(search.flags)
    ? search.flags.split(',').filter((flag) => oneOf(AttendanceEventFlag, flag))
    : []
  return {
    ...((search.view === 'daily' || search.view === 'events') && { view: search.view }),
    ...(typeof search.from === 'string' && isDay(search.from) && { from: search.from }),
    ...(typeof search.to === 'string' && isDay(search.to) && { to: search.to }),
    ...(text(search.departmentId) && { departmentId: search.departmentId }),
    ...(text(search.workLocationId) && { workLocationId: search.workLocationId }),
    ...(oneOf(EmploymentType, search.type) && { type: search.type }),
    ...(oneOf(WorkArrangement, search.arrangement) && { arrangement: search.arrangement }),
    ...(oneOf(AttendanceDayStatus, search.status) && { status: search.status }),
    ...(flags.length > 0 && { flags: flags.join(',') }),
    ...((search.voided === true || search.voided === 'true') && { voided: true as const }),
    ...(text(search.q) && { q: search.q }),
  }
}

export function viewOf(search: ReportsSearch): AttendanceReportView {
  return search.view ?? 'recap'
}

/** `date` plus `months` calendar months, clamped to the end of a shorter month (as the API). */
export function addMonths(date: string, months: number): string {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number)
  const index = year * 12 + (month - 1) + months
  const targetYear = Math.floor(index / 12)
  const targetMonth = (index % 12) + 1
  const lastDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate()
  const pad = (value: number, size = 2) => String(value).padStart(size, '0')
  return `${pad(targetYear, 4)}-${pad(targetMonth)}-${pad(Math.min(day, lastDay))}`
}

/** The last day of the month of `date`. */
export function monthEnd(date: string): string {
  const [year = 0, month = 1] = date.split('-').map(Number)
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return `${date.slice(0, 7)}-${String(last).padStart(2, '0')}`
}

/** The period shown: the search's, or this month. */
export function periodOf(search: ReportsSearch, today: string): { from: string; to: string } {
  return {
    from: search.from ?? `${today.slice(0, 7)}-01`,
    to: search.to ?? monthEnd(today),
  }
}

/** What is wrong with a period for a view, as the API checks it, if anything. */
export function periodProblem(
  view: AttendanceReportView,
  from: string,
  to: string,
): 'invalid' | 'tooLong' | null {
  if (from > to) return 'invalid'
  if (view === 'recap') return to >= addMonths(from, MAX_RECAP_MONTHS) ? 'tooLong' : null
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1
  return days > MAX_DETAIL_DAYS ? 'tooLong' : null
}

/** The events view's flags as a list. */
export function flagsOf(search: ReportsSearch): AttendanceEventFlag[] {
  return (search.flags?.split(',') ?? []).filter((flag) => oneOf(AttendanceEventFlag, flag))
}

/** The query parameters every view shares, for the lists and the export. */
export function sharedParams(search: ReportsSearch, today: string) {
  const { from, to } = periodOf(search, today)
  return {
    from,
    to,
    departmentId: search.departmentId,
    workLocationId: search.workLocationId,
    employmentType: search.type,
    workArrangement: search.arrangement,
    q: search.q,
  }
}
