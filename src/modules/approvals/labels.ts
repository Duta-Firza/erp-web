import type { TFunction } from 'i18next'
import { ApprovalRequestType } from '@/api/generated/model'

/** The request types the web app has labels for (APR-01; modules add theirs). */
const LABELLED = ['leave_request', 'leave_cancellation', 'attendance_correction'] as const

/** Whether a URL segment names a request type of the API. */
export function isApprovalRequestType(value: string): value is ApprovalRequestType {
  return (Object.values(ApprovalRequestType) as string[]).includes(value)
}

/** "Cuti", "Pembatalan cuti", "Koreksi absensi"; any other type shows its code. */
export function requestTypeLabel(t: TFunction<'approvals'>, type: string): string {
  return (LABELLED as readonly string[]).includes(type)
    ? t(`types.${type as (typeof LABELLED)[number]}`)
    : type
}
