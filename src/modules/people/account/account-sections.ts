import type { LucideIcon } from 'lucide-react'
import {
  BellIcon,
  Building2Icon,
  KeyRoundIcon,
  MonitorSmartphoneIcon,
  ShieldCheckIcon,
  UserRoundIcon,
} from 'lucide-react'

/** The pages of the account area (`/account/...`), outside any company. */
export type AccountPath =
  | '/account'
  | '/account/password'
  | '/account/security'
  | '/account/sessions'
  | '/account/companies'
  | '/account/notifications'

export interface AccountSection {
  id: 'profile' | 'password' | 'security' | 'sessions' | 'companies' | 'notifications'
  to: AccountPath
  icon: LucideIcon
  /** Match the path exactly for the active state (the hub). */
  exact?: boolean
}

/**
 * The account area's sections, in display order: the desktop section menu and the hub's links on
 * smaller screens both read this list (PPL-05; IAM-04, PPL-02, PLT-04 and OPS-05 add theirs).
 */
export const accountSections: readonly AccountSection[] = [
  { id: 'profile', to: '/account', icon: UserRoundIcon, exact: true },
  { id: 'password', to: '/account/password', icon: KeyRoundIcon },
  { id: 'security', to: '/account/security', icon: ShieldCheckIcon },
  { id: 'sessions', to: '/account/sessions', icon: MonitorSmartphoneIcon },
  { id: 'companies', to: '/account/companies', icon: Building2Icon },
  { id: 'notifications', to: '/account/notifications', icon: BellIcon },
]
