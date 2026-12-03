import { useRouter } from '@tanstack/react-router'
import { type ReactNode, useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavItems } from '@/app/navigation'
import { OfflineBanner } from '@/components/offline-banner'
import { mediaQueries } from '@/lib/media'
import { readStorage, storageKeys, writeStorage } from '@/lib/storage'
import { useMediaQuery } from '@/lib/use-media-query'
import { cn } from '@/lib/utils'
import { BottomTabBar } from './bottom-tab-bar'
import { Sidebar } from './sidebar'
import { MAIN_CONTENT_ID, SkipLink } from './skip-link'
import { TopAppBar } from './top-app-bar'

/**
 * The layout frame for signed-in pages (docs/03-design/responsive-layout.md):
 * - mobile (< 768px): top app bar and bottom tab bar;
 * - tablet (768-1023px): icon rail that expands over the content;
 * - desktop (>= 1024px): grouped sidebar that collapses to the rail (remembered).
 */
interface AppShellProps {
  children: ReactNode
  /** The signed-in user's menu at the bottom of the sidebar or rail (tablet and desktop). */
  account?: (props: { expanded: boolean }) => ReactNode
  /** Trailing actions of the mobile top app bar, for example the user menu. */
  topBarActions?: ReactNode
  /** Replaces the app identity in the top app bar (mobile), for example the company switcher. */
  topBarIdentity?: ReactNode
  /** Replaces the app identity at the top of the sidebar or rail (tablet, desktop). */
  sidebarHeader?: (props: { expanded: boolean }) => ReactNode
  /**
   * Actions at the top right of the content (tablet, desktop), for example the notification bell.
   * On mobile they belong in `topBarActions`.
   */
  headerActions?: ReactNode
}

export function AppShell({
  children,
  account,
  topBarActions,
  topBarIdentity,
  sidebarHeader,
  headerActions,
}: AppShellProps) {
  const { t } = useTranslation()
  const router = useRouter()
  const items = useNavItems()
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const [desktopCollapsed, setDesktopCollapsed] = useState(
    () => readStorage(storageKeys.sidebarCollapsed) === 'true',
  )
  const [tabletExpanded, setTabletExpanded] = useState(false)

  const expanded = isDesktop ? !desktopCollapsed : tabletExpanded
  const overlay = !isDesktop && tabletExpanded

  const toggleSidebar = useCallback(() => {
    if (isDesktop) {
      setDesktopCollapsed((collapsed) => {
        writeStorage(storageKeys.sidebarCollapsed, String(!collapsed))
        return !collapsed
      })
    } else {
      setTabletExpanded((open) => !open)
    }
  }, [isDesktop])

  // The expanded rail on tablet closes on navigation and on Escape.
  useEffect(() => router.subscribe('onBeforeNavigate', () => setTabletExpanded(false)), [router])
  useEffect(() => {
    if (!overlay) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setTabletExpanded(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [overlay])

  return (
    <div className="min-h-dvh">
      <SkipLink />
      <Sidebar
        items={items}
        expanded={expanded}
        overlay={overlay}
        onToggle={toggleSidebar}
        account={account}
        header={sidebarHeader}
      />
      {overlay && (
        <button
          type="button"
          tabIndex={-1}
          aria-label={t('nav.collapse')}
          className="fixed inset-0 z-30 hidden cursor-default bg-black/30 md:block lg:hidden"
          onClick={() => setTabletExpanded(false)}
        />
      )}
      <div
        className={cn(
          'flex min-h-dvh min-w-0 flex-col md:pl-(--rail-width)',
          !desktopCollapsed && 'lg:pl-(--sidebar-width)',
        )}
      >
        <TopAppBar actions={topBarActions} identity={topBarIdentity} />
        {/* Scrolls with the page: side panels stick to the top of the viewport (md:top-8). */}
        {headerActions && (
          <div className="hidden h-14 items-center justify-end gap-2 border-b px-page md:flex">
            {headerActions}
          </div>
        )}
        <OfflineBanner />
        <main
          id={MAIN_CONTENT_ID}
          tabIndex={-1}
          className="flex-1 pb-[calc(var(--tab-bar-height)+var(--safe-bottom))] outline-none md:pb-0"
        >
          <div
            className={cn(
              'mx-auto w-full max-w-6xl px-page pt-5 pb-8 md:pt-8',
              headerActions && 'md:pt-6',
            )}
          >
            {children}
          </div>
        </main>
      </div>
      <BottomTabBar items={items} />
    </div>
  )
}
