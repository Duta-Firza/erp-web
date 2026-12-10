import { type ReactNode, useCallback, useState } from 'react'
import { ThemeToggleButton } from '@/app/theme'
import { AppShell } from '@/components/shell/app-shell'
import { UserMenu } from '@/modules/iam/user-menu'
import { LanguageMenu } from '@/modules/people/account/language-menu'
import { NotificationBell } from '@/modules/platform/notifications/notification-bell'
import {
  GlobalSearch,
  SearchButton,
  SearchField,
  useSearchShortcut,
} from '@/modules/platform/search/global-search'

interface SignedInShellProps {
  children: ReactNode
  /** Inside a company, the company switcher takes the place of the app name (ORG-03). */
  topBarIdentity?: ReactNode
  sidebarHeader?: (props: { expanded: boolean }) => ReactNode
}

/**
 * The app shell of a signed-in person: the global search (PLT-05), the notification bell (PLT-04)
 * and the user menu, and from 768 px the language and theme switches before the bell (PPL-05
 * change, 2026-12-09).
 */
export function SignedInShell({ children, topBarIdentity, sidebarHeader }: SignedInShellProps) {
  const [searchOpen, setSearchOpen] = useState(false)
  const openSearch = useCallback(() => setSearchOpen(true), [])
  useSearchShortcut(searchOpen, setSearchOpen)
  return (
    <AppShell
      topBarActions={
        <>
          <SearchButton onOpen={openSearch} />
          <NotificationBell variant="topBar" />
          <UserMenu />
        </>
      }
      headerSearch={<SearchField onOpen={openSearch} />}
      headerActions={
        <>
          <LanguageMenu />
          <ThemeToggleButton />
          <NotificationBell variant="header" />
          <UserMenu variant="header" />
        </>
      }
      topBarIdentity={topBarIdentity}
      sidebarHeader={sidebarHeader}
    >
      {children}
      <GlobalSearch open={searchOpen} onOpenChange={setSearchOpen} />
    </AppShell>
  )
}
