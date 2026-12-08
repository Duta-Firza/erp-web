import type { MeResponse } from '@/api/generated/model'
import type { HelpAudience } from './content/types'

const HR_ROLES: readonly string[] = ['company_admin', 'hr_admin']

/**
 * Who the signed-in person is for Bantuan's "Untuk kamu" (OPS-06), from `/me`: an employee with an
 * active employment anywhere, a manager who can approve anywhere, an HR or company admin anywhere,
 * a group admin, and always `everyone`. Display only: every article stays open to everyone.
 */
export function audiencesOf(me: MeResponse | undefined): ReadonlySet<HelpAudience> {
  const audiences = new Set<HelpAudience>(['everyone'])
  if (!me) return audiences
  for (const company of me.companies) {
    if (company.roles.includes('employee')) audiences.add('employee')
    if (company.canApprove) audiences.add('manager')
    if (company.roles.some((role) => HR_ROLES.includes(role))) audiences.add('hr')
  }
  if (me.groupRoles.length > 0) audiences.add('group_admin')
  return audiences
}
