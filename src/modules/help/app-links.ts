import type { LinkProps } from '@tanstack/react-router'
import { useActiveCompany } from '@/app/navigation'
import { useMe } from '@/modules/iam/session'
import { findCompany, lastCompanyCode } from '@/modules/org/active-company'
import type { AppLinkTarget } from './content/types'

const companyPaths = {
  home: '/$company',
  attendance: '/$company/attendance',
  leave: '/$company/leave',
  requests: '/$company/requests',
  approvals: '/$company/approvals',
} as const satisfies Partial<Record<AppLinkTarget, LinkProps['to']>>

const plainPaths = {
  notifications: '/notifications',
  account: '/account',
  password: '/account/password',
  sessions: '/account/sessions',
  notificationSettings: '/account/notifications',
  myFeedback: '/help/feedback',
  groupCompanies: '/group/companies',
  groupUsers: '/group/users',
  groupHolidays: '/group/holidays',
} as const satisfies Partial<Record<AppLinkTarget, LinkProps['to']>>

export type ResolvedAppLink =
  | { to: (typeof companyPaths)[keyof typeof companyPaths]; params: { company: string } }
  | { to: (typeof plainPaths)[keyof typeof plainPaths]; params?: undefined }

function isCompanyTarget(target: AppLinkTarget): target is keyof typeof companyPaths {
  return target in companyPaths
}

function isPlainTarget(target: AppLinkTarget): target is keyof typeof plainPaths {
  return target in plainPaths
}

/**
 * Where a guide's in-app link goes. Company pages open in the active company, or in the last one
 * used (Bantuan is outside any company). Without a company, a company link resolves to nothing.
 */
export function useAppLink(target: AppLinkTarget): ResolvedAppLink | undefined {
  const me = useMe()
  const active = useActiveCompany()
  if (isPlainTarget(target)) return { to: plainPaths[target] }
  if (!isCompanyTarget(target)) return undefined
  const last = lastCompanyCode()
  const company = active ?? (last ? findCompany(me, last) : undefined) ?? me?.companies[0]
  if (!company) return undefined
  return { to: companyPaths[target], params: { company: company.code.toLowerCase() } }
}
