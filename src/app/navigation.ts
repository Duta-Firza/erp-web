import { useParams, useRouterState } from '@tanstack/react-router'
import type { LucideIcon } from 'lucide-react'
import {
  ArrowLeftIcon,
  BriefcaseIcon,
  Building2Icon,
  BuildingIcon,
  ClipboardListIcon,
  ClockIcon,
  ContactIcon,
  FolderTreeIcon,
  HistoryIcon,
  HouseIcon,
  KeyRoundIcon,
  ListChecksIcon,
  MapPinIcon,
  MenuIcon,
  NetworkIcon,
  SettingsIcon,
  ShieldCheckIcon,
  SlidersHorizontalIcon,
  UsersIcon,
  UsersRoundIcon,
} from 'lucide-react'
import type { MeCompany, MeResponse, PermissionCode } from '@/api/generated/model'
import { can, hasGroupArea } from '@/modules/iam/permissions'
import { useMe } from '@/modules/iam/session'
import { findCompany, lastCompanyCode } from '@/modules/org/active-company'

export type NavItemId =
  | 'home'
  | 'attendance'
  | 'requests'
  | 'approvals'
  | 'people'
  | 'directory'
  | 'team'
  | 'companyProfile'
  | 'companySettings'
  | 'workLocations'
  | 'departments'
  | 'positions'
  | 'companyAccess'
  | 'companyAudit'
  | 'more'
  | 'groupArea'
  | 'groupCompanies'
  | 'groupAdmins'
  | 'groupUsers'
  | 'groupAudit'
  | 'groupSettings'
  | 'backToApp'
export type NavGroupId = 'main' | 'company' | 'admin' | 'group' | 'account'

type CompanyPath =
  | '/$company'
  | '/$company/attendance'
  | '/$company/requests'
  | '/$company/approvals'
  | '/$company/people'
  | '/$company/directory'
  | '/$company/team'
  | '/$company/more'
  | '/$company/settings/company'
  | '/$company/settings/general'
  | '/$company/settings/locations'
  | '/$company/settings/departments'
  | '/$company/settings/positions'
  | '/$company/settings/access'
  | '/$company/settings/audit'
type PlainPath =
  | '/'
  | '/group'
  | '/group/companies'
  | '/group/admins'
  | '/group/users'
  | '/group/audit'
  | '/group/settings'

interface NavItemBase {
  id: NavItemId
  icon: LucideIcon
  /** Sidebar group on tablet and desktop. */
  group: NavGroupId
  /** Match the path exactly for the active state (needed for home). */
  exact?: boolean
  /** Left out of the mobile bottom tab bar (on mobile, the More page links to it). */
  desktopOnly?: boolean
}

/** A navigation item, ready for `<Link to={item.to} params={item.params}>`. */
export type NavItem = NavItemBase &
  ({ to: CompanyPath; params: { company: string } } | { to: PlainPath; params?: undefined })

interface CompanyNavDefinition extends NavItemBase {
  to: CompanyPath
  /** Shown only with this permission in the active company (display only). */
  permission?: PermissionCode
  visible?: (me: MeResponse, company: MeCompany) => boolean
}

interface GroupNavDefinition extends NavItemBase {
  to: PlainPath
  /** Shown only with this group permission (display only). */
  permission?: PermissionCode
}

/**
 * Approvals is for people who approve something: for now, users with an admin role in the active
 * company or a group role (IAM-05). The manager tree (PPL-01) and approvals (Phase 3) refine it.
 */
function approvesSomething(me: MeResponse, company: MeCompany): boolean {
  // The implicit `employee` role (an active employment) approves nothing by itself.
  return me.groupRoles.length > 0 || company.roles.some((role) => role !== 'employee')
}

/** "Tim saya" (PPL-03) is for members with an active employment (the implicit `employee` role). */
export function isEmployed(_me: MeResponse, company: MeCompany): boolean {
  return company.roles.includes('employee')
}

/** The app's navigation inside a company (`/$company/...`), in display order. */
const companyNavDefinitions: readonly CompanyNavDefinition[] = [
  { id: 'home', to: '/$company', icon: HouseIcon, group: 'main', exact: true },
  { id: 'attendance', to: '/$company/attendance', icon: ClockIcon, group: 'main' },
  { id: 'requests', to: '/$company/requests', icon: ClipboardListIcon, group: 'main' },
  {
    id: 'approvals',
    to: '/$company/approvals',
    icon: ListChecksIcon,
    group: 'main',
    visible: approvesSomething,
  },
  {
    id: 'directory',
    to: '/$company/directory',
    icon: ContactIcon,
    group: 'main',
    permission: 'people.directory.read',
    desktopOnly: true,
  },
  {
    id: 'team',
    to: '/$company/team',
    icon: NetworkIcon,
    group: 'main',
    permission: 'people.directory.read',
    visible: isEmployed,
    desktopOnly: true,
  },
  {
    id: 'people',
    to: '/$company/people',
    icon: UsersIcon,
    group: 'main',
    permission: 'people.employee.read',
    desktopOnly: true,
  },
  {
    id: 'companyProfile',
    to: '/$company/settings/company',
    icon: BuildingIcon,
    group: 'company',
    permission: 'org.company.read',
    desktopOnly: true,
  },
  {
    id: 'companySettings',
    to: '/$company/settings/general',
    icon: SlidersHorizontalIcon,
    group: 'company',
    permission: 'org.company_settings.read',
    desktopOnly: true,
  },
  {
    id: 'workLocations',
    to: '/$company/settings/locations',
    icon: MapPinIcon,
    group: 'company',
    permission: 'org.work_location.read',
    desktopOnly: true,
  },
  {
    id: 'departments',
    to: '/$company/settings/departments',
    icon: FolderTreeIcon,
    group: 'company',
    permission: 'org.department.read',
    desktopOnly: true,
  },
  {
    id: 'positions',
    to: '/$company/settings/positions',
    icon: BriefcaseIcon,
    group: 'company',
    permission: 'org.position.read',
    desktopOnly: true,
  },
  {
    id: 'companyAccess',
    to: '/$company/settings/access',
    icon: KeyRoundIcon,
    group: 'company',
    permission: 'iam.role_assignment.read',
    desktopOnly: true,
  },
  {
    id: 'companyAudit',
    to: '/$company/settings/audit',
    icon: HistoryIcon,
    group: 'company',
    permission: 'platform.audit_log.read',
    desktopOnly: true,
  },
  { id: 'more', to: '/$company/more', icon: MenuIcon, group: 'account' },
]

/** The group area's navigation (`/group/...`), for group admins. */
const groupNavDefinitions: readonly GroupNavDefinition[] = [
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
    id: 'groupUsers',
    to: '/group/users',
    icon: UsersRoundIcon,
    group: 'group',
    permission: 'iam.user.read',
  },
  {
    id: 'groupAudit',
    to: '/group/audit',
    icon: HistoryIcon,
    group: 'group',
    permission: 'platform.audit_log.read',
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

/** The link into the group area from the app, on tablet and desktop. */
const groupAreaItem: NavItem = {
  id: 'groupArea',
  to: '/group',
  icon: Building2Icon,
  group: 'admin',
  desktopOnly: true,
}

export type NavArea = 'app' | 'group'

export function navAreaOf(pathname: string): NavArea {
  return pathname === '/group' || pathname.startsWith('/group/') ? 'group' : 'app'
}

/** The group area's items the user can use, in order. */
export function groupNavItems(me: MeResponse | undefined): NavItem[] {
  if (!me) return []
  return groupNavDefinitions
    .filter((item) => item.permission === undefined || can(me, item.permission))
    .map(({ permission: _permission, ...item }) => item)
}

/**
 * The app's items for a company, filtered by what the user can use there (IAM-05, display only).
 * Without a company (the picker, "no company yet"), only the way home and the group area remain.
 */
export function companyNavItems(
  me: MeResponse | undefined,
  company: MeCompany | undefined,
): NavItem[] {
  if (!me) return []
  const items: NavItem[] = []
  if (company) {
    for (const { permission, visible, ...item } of companyNavDefinitions) {
      if (permission && !can(me, permission, company.id)) continue
      if (visible && !visible(me, company)) continue
      items.push({ ...item, params: { company: company.code.toLowerCase() } })
    }
  } else {
    items.push({ id: 'home', to: '/', icon: HouseIcon, group: 'main', exact: true })
  }
  if (hasGroupArea(me)) {
    const moreIndex = items.findIndex((item) => item.id === 'more')
    items.splice(moreIndex === -1 ? items.length : moreIndex, 0, groupAreaItem)
  }
  return items
}

/** The company of the current URL, if the user can open it. */
export function useActiveCompany(): MeCompany | undefined {
  const me = useMe()
  const { company: code } = useParams({ strict: false })
  return code ? findCompany(me, code) : undefined
}

/**
 * The navigation items the current user sees: the group area's items under `/group`, the active
 * company's items elsewhere (outside a company, the last used one's), each filtered by the
 * permissions in `/me`. The shell only reads this list.
 */
export function useNavItems(): readonly NavItem[] {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const me = useMe()
  const active = useActiveCompany()
  if (navAreaOf(pathname) === 'group') return groupNavItems(me)
  const last = lastCompanyCode()
  const fallback = last ? findCompany(me, last) : undefined
  return companyNavItems(me, active ?? fallback)
}
