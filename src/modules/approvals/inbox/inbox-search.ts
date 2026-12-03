import { ApprovalStatus } from '@/api/generated/model'
import { isApprovalRequestType } from '../labels'
import type { InboxSearch } from './approvals-inbox'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The inbox's search params, keeping only valid values (APR-02). */
export function validateInboxSearch(search: Record<string, unknown>): InboxSearch {
  const text = (value: unknown) =>
    typeof value === 'string' && value.trim() !== '' ? value.trim().slice(0, 100) : undefined
  const id = (value: unknown) => (typeof value === 'string' && UUID.test(value) ? value : undefined)
  const type =
    typeof search.type === 'string' && isApprovalRequestType(search.type) ? search.type : undefined
  const status =
    typeof search.status === 'string' &&
    (Object.values(ApprovalStatus) as string[]).includes(search.status)
      ? (search.status as ApprovalStatus)
      : undefined
  return {
    ...(type && { type }),
    ...(text(search.q) && { q: text(search.q) }),
    ...(id(search.instance) && { instance: id(search.instance) }),
    ...(status && { status }),
    ...(id(search.requester) && { requester: id(search.requester) }),
    ...((search.overdue === true || search.overdue === 'true') && { overdue: true as const }),
    ...((search.unassigned === true || search.unassigned === 'true') && {
      unassigned: true as const,
    }),
  }
}
