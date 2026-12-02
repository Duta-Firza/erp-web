import type { AuditSearch } from './audit-log-page'
import { isDateInput } from './audit-range'

const SLUG = /^[a-z][a-z0-9_]{0,63}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Reads the viewer's filters from the URL, dropping anything malformed. */
export function validateAuditSearch(search: Record<string, unknown>, group: boolean): AuditSearch {
  const result: AuditSearch = {}
  if (isDateInput(search.from)) result.from = search.from
  if (isDateInput(search.to)) result.to = search.to
  if (typeof search.actor === 'string' && UUID.test(search.actor)) result.actor = search.actor
  if (typeof search.entityType === 'string' && SLUG.test(search.entityType)) {
    result.entityType = search.entityType
  }
  if (typeof search.action === 'string' && SLUG.test(search.action)) result.action = search.action
  if (
    group &&
    typeof search.company === 'string' &&
    (search.company === 'none' || UUID.test(search.company))
  ) {
    result.company = search.company
  }
  if (typeof search.entry === 'string' && UUID.test(search.entry)) result.entry = search.entry
  return result
}
