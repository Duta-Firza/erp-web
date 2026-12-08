import type { FeedbackCategory } from '@/api/generated/model'
import { isDay } from '@/lib/day'

/**
 * The inbox filters in the URL (OPS-06). No status means "Terbuka" (new and in review). Kept apart
 * from the page, because the route validates it in the entry chunk (OPS-07).
 */
export interface FeedbackInboxSearch {
  status?: 'new' | 'in_review' | 'done' | 'all'
  category?: FeedbackCategory
  companyId?: string
  from?: string
  to?: string
}

const statuses = ['new', 'in_review', 'done', 'all'] as const
const categories = ['bug', 'suggestion', 'question'] as const
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function validateFeedbackInboxSearch(search: Record<string, unknown>): FeedbackInboxSearch {
  const status = statuses.find((value) => value === search.status)
  const category = categories.find((value) => value === search.category)
  const day = (value: unknown) => (typeof value === 'string' && isDay(value) ? value : undefined)
  const from = day(search.from)
  const to = day(search.to)
  return {
    ...(status && { status }),
    ...(category && { category }),
    ...(typeof search.companyId === 'string' &&
      UUID.test(search.companyId) && { companyId: search.companyId }),
    ...(from && { from }),
    ...(to && { to }),
  }
}
