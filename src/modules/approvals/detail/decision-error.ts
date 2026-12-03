import type { TFunction } from 'i18next'
import { isApiProblem } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { formatDateTime } from '@/lib/format'

/**
 * The members `APPROVAL_ALREADY_DECIDED` adds to its problem (APR-01). The outcome is
 * `approvalStatus`, because the problem's own `status` is the HTTP status.
 */
interface AlreadyDecided {
  approvalStatus?: unknown
  decidedBy?: { fullName?: unknown } | null
  decidedAt?: unknown
}

/**
 * The message for a failed decision. For `409 APPROVAL_ALREADY_DECIDED` it says who decided and
 * when: "Pengajuan ini sudah disetujui oleh Sari Dewi pada 3 Des 2026, 09.12." Other refusals (for
 * example a module's balance check) show the API's own message.
 */
export function decisionErrorMessage(
  t: TFunction<'approvals'>,
  tc: TFunction,
  error: unknown,
  language: string,
): string {
  if (!isApiProblem(error)) return problemMessage(tc, error)
  if (error.code === 'APPROVAL_ALREADY_DECIDED') {
    const body = (
      typeof error.body === 'object' && error.body !== null ? error.body : {}
    ) as AlreadyDecided
    const status =
      body.approvalStatus === 'approved' ||
      body.approvalStatus === 'rejected' ||
      body.approvalStatus === 'cancelled'
        ? body.approvalStatus
        : 'decided'
    const name = typeof body.decidedBy?.fullName === 'string' ? body.decidedBy.fullName : undefined
    const at =
      typeof body.decidedAt === 'string' ? formatDateTime(body.decidedAt, language) : undefined
    if (name && at) return t(`decision.alreadyDecidedBy.${status}`, { name, at })
    return t(`decision.alreadyDecided.${status}`)
  }
  // A module refused the decision (for example LEV-05's balance check): its detail is translated.
  if (error.status === 409 && error.problem.detail && !/^[A-Z_]+$/.test(error.problem.detail)) {
    return error.problem.detail
  }
  return problemMessage(tc, error)
}
