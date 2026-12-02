import { useRouterState } from '@tanstack/react-router'
import type { LucideIcon } from 'lucide-react'
import {
  ArrowLeftIcon,
  Building2Icon,
  ClipboardListIcon,
  ClockIcon,
  HouseIcon,
  ListChecksIcon,
  MenuIcon,
  SettingsIcon,
  ShieldCheckIcon,
} from 'lucide-react'
import type { MeResponse, PermissionCode } from '@/api/generated/model'
import { can, hasGroupArea } from '@/modules/iam/permissions'
import { useMe } from '@/modules/iam/session'

export type NavItemId =
  | 'home'
  | 'attendance'
  | 'requests'
  | 'approvals'
  | 'more'
  | 'groupArea'
  | 'groupCompanies'
  | 'groupAdmins'
  | 'groupSettings'
  | 'backToApp'
export type NavGroupId = 'main' | 'group' | 'account'

export interface NavItem {
  id: NavItemId
  to:
    | '/'
    | '/attendance'
    | '/requests'
    | '/approvals'
    | '/more'
    | '/group'
    | '/group/companies'
    | '/group/admins'
    | '/group/settings'
  icon: LucideIcon
  /** Sidebar group on tablet and desktop. */
  group: NavGroupId
  /** Match the path exactly for the active state (needed for `/`). */
  exact?: boolean
  /** Shown only to users with this group permission (display only; the API enforces it). */
  permission?: PermissionCode
  /** Shown only when this holds for the user. */
  visible?: (me: MeResponse | undefined) => boolean
  /** Left out of the mobile bottom tab bar (on mobile, the More page links to it). */
  desktopOnly?: boolean
}

/** Approvals is for people who approve something: for now, users with an admin role (IAM-05). */
function approvesSomething(me: MeResponse | undefined): boolean {
  if (!me) return false
  return me.groupRoles.length > 0 || me.companies.some((company) => company.roles.length > 0)
}

/** The app's navigation, in display order. Labels are `nav.items.<id>` in the common namespace. */
export const appNavItems: readonly NavItem[] = [
  { id: 'home', to: '/', icon: HouseIcon, group: 'main', exact: true },
  { id: 'attendance', to: '/attendance', icon: ClockIcon, group: 'main' },
  { id: 'requests', to: '/requests', icon: ClipboardListIcon, group: 'main' },
  {
    id: 'approvals',
    to: '/approvals',
    icon: ListChecksIcon,
    group: 'main',
    visible: approvesSomething,
  },
  {
    id: 'groupArea',
    to: '/group',
    icon: Building2Icon,
    group: 'group',
    visible: hasGroupArea,
    desktopOnly: true,
  },
  { id: 'more', to: '/more', icon: MenuIcon, group: 'account' },
]

/** The group area's navigation (`/group/...`), for group admins. */
export const groupNavItems: readonly NavItem[] = [
  {
    id: 'groupCompanies',
    to: '/group/companies',
    icon: Building2Icon,
    group: 'group',
    permission: 'org.company.read',
  },
  {
    id: 'groupAdmins',
    to: '/group/admins',
    icon: ShieldCheckIcon,
    group: 'group',
    permission: 'iam.group_role_assignment.manage',
  },
  {
    id: 'groupSettings',
    to: '/group/settings',
    icon: SettingsIcon,
    group: 'group',
    permission: 'org.group_settings.read',
  },
  { id: 'backToApp', to: '/', icon: ArrowLeftIcon, group: 'account', exact: true },
]

export type NavArea = 'app' | 'group'

export function navAreaOf(pathname: string): NavArea {
  return pathname === '/group' || pathname.startsWith('/group/') ? 'group' : 'app'
}

/** The navigation of an area, filtered to what the user can use (IAM-05, display only). */
export function navItemsFor(area: NavArea, me: MeResponse | undefined): NavItem[] {
  const items = area === 'group' ? groupNavItems : appNavItems
  return items.filter(
    (item) =>
      (item.permission === undefined || can(me, item.permission)) &&
      (item.visible === undefined || item.visible(me)),
  )
}

/**
 * The navigation items the current user sees: the group area's items under `/group`, the app's
 * items elsewhere, each filtered by the permissions in `/me`. Seam: the company prefix (ORG-03)
 * moves the app routes under `/$company/...` and changes `to` here; the shell only reads this list.
 */
export function useNavItems(): readonly NavItem[] {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const me = useMe()
  return navItemsFor(navAreaOf(pathname), me)
}
