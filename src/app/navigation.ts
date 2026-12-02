import type { LucideIcon } from 'lucide-react'
import { ClipboardListIcon, ClockIcon, HouseIcon, ListChecksIcon, MenuIcon } from 'lucide-react'

export type NavItemId = 'home' | 'attendance' | 'requests' | 'approvals' | 'more'
export type NavGroupId = 'main' | 'account'

export interface NavItem {
  id: NavItemId
  to: '/' | '/attendance' | '/requests' | '/approvals' | '/more'
  icon: LucideIcon
  /** Sidebar group on tablet and desktop. */
  group: NavGroupId
  /** Match the path exactly for the active state (needed for `/`). */
  exact?: boolean
}

/** Primary navigation, in display order. Labels are `nav.items.<id>` in the common namespace. */
export const navItems: readonly NavItem[] = [
  { id: 'home', to: '/', icon: HouseIcon, group: 'main', exact: true },
  { id: 'attendance', to: '/attendance', icon: ClockIcon, group: 'main' },
  { id: 'requests', to: '/requests', icon: ClipboardListIcon, group: 'main' },
  { id: 'approvals', to: '/approvals', icon: ListChecksIcon, group: 'main' },
  { id: 'more', to: '/more', icon: MenuIcon, group: 'account' },
]

/**
 * The navigation items the current user sees. Every item is visible today. Seams for later:
 *
 * - Role-aware tabs (IAM-05): filter here with the permissions from `/me`, for example hide
 *   Approvals for users who approve nothing. The bottom tab bar adapts to four or five items.
 * - Company prefix (ORG-03): these routes move under `/$company/...`. Change `to` here (and pass
 *   the company param); the shell components only read this list.
 */
export function useNavItems(): readonly NavItem[] {
  return navItems
}
