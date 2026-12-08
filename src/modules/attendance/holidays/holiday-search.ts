/**
 * The search params of the holidays pages (ATT-01). Kept apart from the page components, because the
 * routes validate them in the entry chunk (OPS-07): no component imports here.
 */
export interface HolidaysSearch {
  year?: number
  status?: 'all'
}

/** The year and status of a holidays page from its raw search params. */
export function validateHolidaysSearch(search: Record<string, unknown>): HolidaysSearch {
  const year = Number(search.year)
  return {
    ...(Number.isInteger(year) && year >= 2000 && year <= 2100 && { year }),
    ...(search.status === 'all' && { status: 'all' as const }),
  }
}
