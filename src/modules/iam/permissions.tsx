import { type ReactNode, useCallback } from 'react'
import type { MeResponse, PermissionCode } from '@/api/generated/model'
import { useMe } from './session'

/*
 * Permission checks for display only (IAM-05). They read `/me` and decide what to show or hide;
 * the API enforces every permission itself, so hiding something here is never a security measure.
 */

/**
 * Whether the user holds `permission`: in the company `companyId` (its effective permissions,
 * which include grants from group roles), or, without a company, from their group roles.
 */
export function can(
  me: MeResponse | undefined,
  permission: PermissionCode,
  companyId?: string,
): boolean {
  if (!me) return false
  if (companyId === undefined) return me.groupPermissions.includes(permission)
  return me.companies.some(
    (company) => company.id === companyId && company.permissions.includes(permission),
  )
}

export type CanFunction = (permission: PermissionCode, companyId?: string) => boolean

/** `can` bound to the signed-in user. */
export function useCan(): CanFunction {
  const me = useMe()
  return useCallback(
    (permission: PermissionCode, companyId?: string) => can(me, permission, companyId),
    [me],
  )
}

interface CanProps {
  permission: PermissionCode
  companyId?: string
  children: ReactNode
  /** Shown instead, for example a disabled control or a no-access state. */
  fallback?: ReactNode
}

/** Renders `children` only for users who hold the permission (display only, see above). */
export function Can({ permission, companyId, children, fallback = null }: CanProps) {
  const allowed = useCan()(permission, companyId)
  return <>{allowed ? children : fallback}</>
}

/** The group permissions that open a page of the group area (`/group/...`). */
export const groupAreaPermissions = [
  'org.company.read',
  'iam.group_role_assignment.manage',
  'iam.user.read',
  'attendance.national_holiday.manage',
  'platform.audit_log.read',
  'org.group_settings.read',
] as const satisfies readonly PermissionCode[]

/** Whether the user can open the group area at all. */
export function hasGroupArea(me: MeResponse | undefined): boolean {
  return groupAreaPermissions.some((permission) => can(me, permission))
}
