import type { ApprovalDetail } from '@/api/generated/model'
import { formatDayRange } from '@/lib/format'

/**
 * One line naming what is decided ("Cuti Tahunan · Dewi Lestari · 22–24 Des"), for the decision
 * sheet and its toasts. Its own module (OPS-08), so the inbox uses it without the detail's code.
 */
export function decisionSummary(
  item: Pick<ApprovalDetail, 'card' | 'requester'>,
  language: string,
): string {
  const period = item.card.period
    ? formatDayRange(item.card.period.from, item.card.period.to, language)
    : undefined
  return [item.card.title, item.requester.fullName, period].filter(Boolean).join(' · ')
}
