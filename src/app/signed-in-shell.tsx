import type { ReactNode } from 'react'
import { AppShell } from '@/components/shell/app-shell'
import { UserMenu } from '@/modules/iam/user-menu'
import { NotificationBell } from '@/modules/platform/notifications/notification-bell'

interface SignedInShellProps {
  children: ReactNode
  /** Inside a company, the company switcher takes the place of the app name (ORG-03). */
  topBarIdentity?: ReactNode
  sidebarHeader?: (props: { expanded: boolean }) => ReactNode
}

/** The app shell of a signed-in person: the user menu and the notification bell (PLT-04). */
export function SignedInShell({ children, topBarIdentity, sidebarHeader }: SignedInShellProps) {
  return (
    <AppShell
      account={({ expanded }) => <UserMenu expanded={expanded} />}
      topBarActions={
        <>
          <NotificationBell variant="topBar" />
          <UserMenu variant="topBar" />
        </>
      }
      headerActions={<NotificationBell variant="header" />}
      topBarIdentity={topBarIdentity}
      sidebarHeader={sidebarHeader}
    >
      {children}
    </AppShell>
  )
}
