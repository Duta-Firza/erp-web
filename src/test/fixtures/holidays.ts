/*
 * Holidays (ATT-01) for the MSW handlers and the Playwright API mock: a small group calendar and
 * one DF company holiday, in the year asked for, so the tests never depend on the current date.
 * DF works on the collective leave day. Relative imports only.
 */
import type { Holiday, HolidayCalendarEntry, HolidayType } from '../../api/generated/model'
import { ids } from './index'

/** A stable holiday ID from its calendar, year and position. */
function holidayId(scope: 'g' | 'c', year: number, index: number): string {
  return `01938000-0000-7000-8000-${scope === 'g' ? 'a' : 'c'}${String(year)}${String(index).padStart(7, '0')}`
}

function holiday(
  id: string,
  date: string,
  name: string,
  type: HolidayType,
  scope: Holiday['scope'],
): Holiday {
  return {
    id,
    date,
    name,
    type,
    scope,
    archivedAt: null,
    createdAt: '2026-12-01T02:00:00Z',
    updatedAt: '2026-12-01T02:00:00Z',
  }
}

/** The group calendar of `year`, sorted by date. */
export function groupHolidayFixtures(year: number): Holiday[] {
  return [
    holiday(holidayId('g', year, 1), `${year}-01-01`, 'Tahun Baru Masehi', 'national', 'group'),
    holiday(
      holidayId('g', year, 2),
      `${year}-05-01`,
      'Hari Buruh Internasional',
      'national',
      'group',
    ),
    holiday(holidayId('g', year, 3), `${year}-08-17`, 'Hari Kemerdekaan RI', 'national', 'group'),
    holiday(
      holidayId('g', year, 4),
      `${year}-12-24`,
      'Cuti Bersama Natal',
      'collective_leave',
      'group',
    ),
    holiday(holidayId('g', year, 5), `${year}-12-25`, 'Hari Raya Natal', 'national', 'group'),
  ]
}

/** Company holidays of `year` by company ID: DF has its anniversary. */
export function companyHolidayFixtures(year: number): Map<string, Holiday[]> {
  return new Map([
    [
      ids.df,
      [
        holiday(
          holidayId('c', year, 1),
          `${year}-06-10`,
          'Ulang Tahun Perusahaan',
          'company',
          'company',
        ),
      ],
    ],
  ])
}

/** Reasons a company works on a group holiday, by company ID and holiday ID. */
export function holidayExclusionFixtures(year: number): Map<string, Map<string, string | null>> {
  return new Map([[ids.df, new Map([[holidayId('g', year, 4), 'Gudang tetap beroperasi']])]])
}

/**
 * The effective calendar of a company (`GET /holidays`): group holidays with their observance and
 * the company's own, sorted by date. Archived group rows are left out; archived company rows only
 * with `includeArchived`.
 */
export function effectiveCalendar(
  group: readonly Holiday[],
  company: readonly Holiday[],
  exclusions: ReadonlyMap<string, string | null>,
  includeArchived: boolean,
): HolidayCalendarEntry[] {
  const entries: HolidayCalendarEntry[] = [
    ...group
      .filter((row) => !row.archivedAt)
      .map((row) => ({
        id: row.id,
        date: row.date,
        name: row.name,
        type: row.type,
        scope: row.scope,
        observed: !exclusions.has(row.id),
        exclusionReason: exclusions.get(row.id) ?? null,
        archivedAt: null,
      })),
    ...company
      .filter((row) => includeArchived || !row.archivedAt)
      .map((row) => ({
        id: row.id,
        date: row.date,
        name: row.name,
        type: row.type,
        scope: row.scope,
        observed: true,
        exclusionReason: null,
        archivedAt: row.archivedAt,
      })),
  ]
  return entries.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name))
}

/** The current year in Jakarta, the default calendar year of the mocks. */
export function currentYear(now = new Date()): number {
  return Number(
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric' }).format(now),
  )
}
