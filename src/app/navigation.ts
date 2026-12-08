import { useParams, useRouterState } from '@tanstack/react-router'
import type { LucideIcon } from 'lucide-react'
import {
  ActivityIcon,
  ArrowLeftIcon,
  BriefcaseIcon,
  Building2Icon,
  BuildingIcon,
  CalendarClockIcon,
  CalendarDaysIcon,
  CircleHelpIcon,
  ClipboardListIcon,
  ClockIcon,
  ContactIcon,
  FolderTreeIcon,
  GitBranchIcon,
  HistoryIcon,
  HouseIcon,
  KeyRoundIcon,
  ListChecksIcon,
  MapPinCheckIcon,
  MapPinIcon,
  MenuIcon,
  MessageSquareTextIcon,
  NetworkIcon,
  SettingsIcon,
  ShieldCheckIcon,
  SlidersHorizontalIcon,
  SlidersVerticalIcon,
  TreePalmIcon,
  UsersIcon,
  UsersRoundIcon,
} from 'lucide-react'
import { useGetFeedbackSummary } from '@/api/generated/endpoints/group/group'
import type { MeCompany, MeResponse, PermissionCode } from '@/api/generated/model'
import { useApprovalsSummary } from '@/modules/approvals/use-approvals-summary'
import { can, hasGroupArea } from '@/modules/iam/permissions'
import { useMe } from '@/modules/iam/session'
import { findCompany, lastCompanyCode } from '@/modules/org/active-company'

export type NavItemId =
  | 'home'
  | 'attendance'
  | 'leave'
  | 'requests'
  | 'approvals'
  | 'people'
  | 'directory'
  | 'team'
  | 'companyProfile'
  | 'companySettings'
  | 'workLocations'
  | 'holidays'
  | 'schedules'
  | 'attendancePolicy'
  | 'approvalFlows'
  | 'leaveSettings'
  | 'departments'
  | 'positions'
  | 'companyAccess'
  | 'companyAudit'
  | 'more'
  | 'groupArea'
  | 'groupCompanies'
  | 'groupAdmins'
  | 'groupUsers'
  | 'groupHolidays'
  | 'groupAudit'
  | 'groupSettings'
  | 'groupSystem'
  | 'groupFeedback'
  | 'groupMore'
  | 'backToApp'
  | 'help'
export type NavGroupId = 'main' | 'company' | 'admin' | 'group' | 'account'

type CompanyPath =
  | '/$company'
  | '/$company/attendance'
  | '/$company/leave'
  | '/$company/requests'
  | '/$company/approvals'
  | '/$company/people'
  | '/$company/directory'
  | '/$company/team'
  | '/$company/more'
  | '/$company/settings/company'
  | '/$company/settings/general'
  | '/$company/settings/locations'
  | '/$company/settings/holidays'
  | '/$company/settings/schedules'
  | '/$company/settings/attendance'
  | '/$company/settings/approvals'
  | '/$company/settings/leave'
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
  | '/group/holidays'
  | '/group/audit'
  | '/group/settings'
  | '/group/system'
  | '/group/feedback'
  | '/group/more'
  | '/help'

interface NavItemBase {
  id: NavItemId
  icon: LucideIcon
  /** Sidebar group on tablet and desktop. */
  group: NavGroupId
  /** Match the path exactly for the active state (needed for home). */
  exact?: boolean
  /** Left out of the mobile bottom tab bar (on mobile, the More page links to it). */
  desktopOnly?: boolean
  /** Only in the mobile bottom tab bar: the More tab, whose items the sidebar already lists. */
  mobileOnly?: boolean
  /** A shorter label for the mobile tab bar: the label of this item instead of its own. */
  tabLabel?: NavItemId
  /** A count shown on the item (waiting approvals, APR-02). */
  badge?: number
}

/** A navigation item, ready for `<Link to={item.to} params={item.params}>`. */
export type NavItem = NavItemBase &
  ({ to: CompanyPath; params: { company: string } } | { to: PlainPath; params?: undefined })

interface CompanyNavDefinition extends NavItemBase {
  to: CompanyPath
  /** Shown only with this permission in the active company (display only). */
  permission?: PermissionCode
  visible?: (me: MeResponse, company: MeCompany) => boolean
  /**
   * An administration page: listed only for admins (see `isCompanyAdmin`) or holders of this
   * permission, which changes the page's data. `null`: admins only (a page with nothing to change).
   */
  admin?: { manage: PermissionCode | null }
}

interface GroupNavDefinition extends NavItemBase {
  to: PlainPath
  /** Shown only with this group permission (display only). */
  permission?: PermissionCode
}

/**
 * "Persetujuan" is for people who can approve something there (APR-02): the server's `canApprove`
 * in `/me` (an approval step of theirs, direct reports, a slot in a flow, or the overview
 * permission). Display only: the API decides.
 */
function approvesSomething(_me: MeResponse, company: MeCompany): boolean {
  return company.canApprove
}

/**
 * "Cuti" (LEV-06) is for members with an active employment, and for holders of the leave read
 * permissions (the team and HR views). Display only: the API decides.
 */
function readsLeave(me: MeResponse, company: MeCompany): boolean {
  return (
    isEmployed(me, company) ||
    can(me, 'leave.balance.read', company.id) ||
    can(me, 'leave.record.read', company.id)
  )
}

/** "Tim saya" (PPL-03) is for members with an active employment (the implicit `employee` role). */
export function isEmployed(_me: MeResponse, company: MeCompany): boolean {
  return company.roles.includes('employee')
}

/** Company roles that administer a company. The implicit `employee` role is not one of them. */
const ADMIN_ROLES: readonly string[] = ['company_admin', 'hr_admin']

/** An admin of the company: an admin role there, or any group role. */
export function isCompanyAdmin(me: MeResponse, company: MeCompany): boolean {
  return me.groupRoles.length > 0 || company.roles.some((role) => ADMIN_ROLES.includes(role))
}

/** The app's navigation inside a company (`/$company/...`), in display order. */
const companyNavDefinitions: readonly CompanyNavDefinition[] = [
  { id: 'home', to: '/$company', icon: HouseIcon, group: 'main', exact: true },
  { id: 'attendance', to: '/$company/attendance', icon: ClockIcon, group: 'main' },
  // Phones reach "Cuti" from Home, "Lainnya" and "Pengajuan": the tab bar is full (LEV-06).
  {
    id: 'leave',
    to: '/$company/leave',
    icon: TreePalmIcon,
    group: 'main',
    visible: readsLeave,
    desktopOnly: true,
  },
  // "Pengajuan" is for members with an active employment (APR-02).
  {
    id: 'requests',
    to: '/$company/requests',
    icon: ClipboardListIcon,
    group: 'main',
    visible: isEmployed,
  },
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
    admin: { manage: 'people.employee.manage' },
    desktopOnly: true,
  },
  {
    id: 'companyProfile',
    to: '/$company/settings/company',
    icon: BuildingIcon,
    group: 'company',
    permission: 'org.company.read',
    admin: { manage: 'org.company.update' },
    desktopOnly: true,
  },
  {
    id: 'companySettings',
    to: '/$company/settings/general',
    icon: SlidersHorizontalIcon,
    group: 'company',
    permission: 'org.company_settings.read',
    admin: { manage: 'org.company_settings.update' },
    desktopOnly: true,
  },
  {
    id: 'workLocations',
    to: '/$company/settings/locations',
    icon: MapPinIcon,
    group: 'company',
    permission: 'org.work_location.read',
    admin: { manage: 'org.work_location.manage' },
    desktopOnly: true,
  },
  {
    id: 'holidays',
    to: '/$company/settings/holidays',
    icon: CalendarDaysIcon,
    group: 'company',
    permission: 'attendance.holiday.read',
    admin: { manage: 'attendance.holiday.manage' },
    desktopOnly: true,
  },
  {
    id: 'schedules',
    to: '/$company/settings/schedules',
    icon: CalendarClockIcon,
    group: 'company',
    permission: 'attendance.schedule.read',
    admin: { manage: 'attendance.schedule.manage' },
    desktopOnly: true,
  },
  {
    id: 'attendancePolicy',
    to: '/$company/settings/attendance',
    icon: MapPinCheckIcon,
    group: 'company',
    permission: 'attendance.policy.read',
    admin: { manage: 'attendance.policy.update' },
    desktopOnly: true,
  },
  {
    id: 'approvalFlows',
    to: '/$company/settings/approvals',
    icon: GitBranchIcon,
    group: 'company',
    permission: 'approvals.flow.read',
    admin: { manage: 'approvals.flow.manage' },
    desktopOnly: true,
  },
  {
    id: 'leaveSettings',
    to: '/$company/settings/leave',
    icon: SlidersVerticalIcon,
    group: 'company',
    permission: 'leave.type.read',
    admin: { manage: 'leave.type.manage' },
    desktopOnly: true,
  },
  {
    id: 'departments',
    to: '/$company/settings/departments',
    icon: FolderTreeIcon,
    group: 'company',
    permission: 'org.department.read',
    admin: { manage: 'org.department.manage' },
    desktopOnly: true,
  },
  {
    id: 'positions',
    to: '/$company/settings/positions',
    icon: BriefcaseIcon,
    group: 'company',
    permission: 'org.position.read',
    admin: { manage: 'org.position.manage' },
    desktopOnly: true,
  },
  {
    id: 'companyAccess',
    to: '/$company/settings/access',
    icon: KeyRoundIcon,
    group: 'company',
    permission: 'iam.role_assignment.read',
    admin: { manage: 'iam.role_assignment.manage' },
    desktopOnly: true,
  },
  {
    id: 'companyAudit',
    to: '/$company/settings/audit',
    icon: HistoryIcon,
    group: 'company',
    permission: 'platform.audit_log.read',
    admin: { manage: null },
    desktopOnly: true,
  },
  { id: 'more', to: '/$company/more', icon: MenuIcon, group: 'account' },
]

/** "Bantuan" (OPS-06) in the sidebar's "Akun" group. Phones reach it from "Lainnya" and the menu. */
const helpItem: NavItem = {
  id: 'help',
  to: '/help',
  icon: CircleHelpIcon,
  group: 'account',
  desktopOnly: true,
}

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
    desktopOnly: true,
  },
  {
    id: 'groupUsers',
    to: '/group/users',
    icon: UsersRoundIcon,
    group: 'group',
    permission: 'iam.user.read',
  },
  {
    id: 'groupHolidays',
    to: '/group/holidays',
    icon: CalendarDaysIcon,
    group: 'group',
    // "Hari libur nasional" does not fit a tab: in the group area, "Hari libur" is clear.
    tabLabel: 'holidays',
    permission: 'attendance.national_holiday.manage',
  },
  {
    id: 'groupAudit',
    to: '/group/audit',
    icon: HistoryIcon,
    group: 'group',
    permission: 'platform.audit_log.read',
    desktopOnly: true,
  },
  {
    id: 'groupSettings',
    to: '/group/settings',
    icon: SettingsIcon,
    group: 'group',
    permission: 'org.group_settings.read',
    desktopOnly: true,
  },
  // OPS-06: the feedback inbox, with the number of new items.
  {
    id: 'groupFeedback',
    to: '/group/feedback',
    icon: MessageSquareTextIcon,
    group: 'group',
    permission: 'platform.feedback.read',
    desktopOnly: true,
  },
  // OPS-04: dependencies, queues and scheduled jobs, read-only.
  {
    id: 'groupSystem',
    to: '/group/system',
    icon: ActivityIcon,
    group: 'group',
    permission: 'platform.system_status.read',
    desktopOnly: true,
  },
  {
    id: 'backToApp',
    to: '/',
    icon: ArrowLeftIcon,
    group: 'account',
    exact: true,
    desktopOnly: true,
  },
  { ...helpItem },
  // Phones get four or five tabs: the items above marked desktopOnly are listed on this page.
  { id: 'groupMore', to: '/group/more', icon: MenuIcon, group: 'account', mobileOnly: true },
]

/**
 * Whether an administration entry is listed (the sidebar and More's "Administrasi"): for admins of
 * the company (an admin role there or any group role) or holders of the page's manage permission.
 * The implicit employee role alone never lists them; their pages still open by URL, read-only.
 */
export function adminEntryVisible(
  me: MeResponse,
  company: MeCompany,
  manage: PermissionCode | null,
): boolean {
  return isCompanyAdmin(me, company) || (manage !== null && can(me, manage, company.id))
}

/**
 * Work locations for a member who may read them but does not administer them (ORG-04: employees
 * see which locations are known): listed with the company information, next to the directory.
 */
export function showsLocationsAsInformation(me: MeResponse, company: MeCompany): boolean {
  return (
    can(me, 'org.work_location.read', company.id) &&
    !adminEntryVisible(me, company, 'org.work_location.manage')
  )
}

const workLocationsInformation: Omit<NavItem, 'params'> & { to: '/$company/settings/locations' } = {
  id: 'workLocations',
  to: '/$company/settings/locations',
  icon: MapPinIcon,
  group: 'main',
  desktopOnly: true,
}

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

/**
 * The group area's items the user can use, in order. `feedbackNew` is the count on "Masukan"
 * (OPS-06).
 */
export function groupNavItems(me: MeResponse | undefined, feedbackNew?: number): NavItem[] {
  if (!me) return []
  return groupNavDefinitions
    .filter((item) => item.permission === undefined || can(me, item.permission))
    .map(({ permission: _permission, ...item }) =>
      item.id === 'groupFeedback' && feedbackNew ? { ...item, badge: feedbackNew } : item,
    )
}

/**
 * The app's items for a company, filtered by what the user can use there (IAM-05, display only).
 * Without a company (the picker, "no company yet"), only the way home and the group area remain.
 * `approvalsPending` is the count on "Persetujuan" (APR-02).
 */
export function companyNavItems(
  me: MeResponse | undefined,
  company: MeCompany | undefined,
  approvalsPending?: number,
): NavItem[] {
  if (!me) return []
  const items: NavItem[] = []
  if (company) {
    const params = { company: company.code.toLowerCase() }
    for (const { permission, visible, admin, ...item } of companyNavDefinitions) {
      if (permission && !can(me, permission, company.id)) continue
      if (visible && !visible(me, company)) continue
      if (admin && !adminEntryVisible(me, company, admin.manage)) continue
      items.push(
        item.id === 'approvals'
          ? { ...item, params, badge: approvalsPending }
          : { ...item, params },
      )
    }
    // Work locations for everyone else (ORG-04): with the company information, read-only, after
    // the directory and "Tim saya".
    if (showsLocationsAsInformation(me, company)) {
      const after = Math.max(...items.map((item, index) => (item.group === 'main' ? index : -1)))
      items.splice(after + 1, 0, { ...workLocationsInformation, params })
    }
  } else {
    items.push({ id: 'home', to: '/', icon: HouseIcon, group: 'main', exact: true })
  }
  if (hasGroupArea(me)) {
    const moreIndex = items.findIndex((item) => item.id === 'more')
    items.splice(moreIndex === -1 ? items.length : moreIndex, 0, groupAreaItem)
  }
  items.push(helpItem)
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
  const group = navAreaOf(pathname) === 'group'
  // The count is per company: asked only inside one (the URL's), from people who can approve.
  const summary = useApprovalsSummary(Boolean(active?.canApprove) && !group)
  // The new feedback count (OPS-06): on focus and every 60 seconds while visible.
  const feedback = useGetFeedbackSummary({
    query: {
      enabled: group && Boolean(me && can(me, 'platform.feedback.read')),
      refetchInterval: 60_000,
      refetchIntervalInBackground: false,
      retry: false,
    },
  })
  if (group) return groupNavItems(me, feedback.data?.new)
  const last = lastCompanyCode()
  const fallback = last ? findCompany(me, last) : undefined
  return companyNavItems(me, active ?? fallback, active ? summary.data?.pending : undefined)
}
