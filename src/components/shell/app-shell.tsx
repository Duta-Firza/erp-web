import { useRouter } from '@tanstack/react-router'
import { type ReactNode, useCallback, useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavItems } from '@/app/navigation'
import { OfflineBanner } from '@/components/offline-banner'
import { mediaQueries } from '@/lib/media'
import { readStorage, storageKeys, writeStorage } from '@/lib/storage'
import { useMediaQuery } from '@/lib/use-media-query'
import { cn } from '@/lib/utils'
import { BottomTabBar } from './bottom-tab-bar'
import { Sidebar, SidebarToggle } from './sidebar'
import { MAIN_CONTENT_ID, SkipLink } from './skip-link'
import { TopAppBar } from './top-app-bar'

/**
 * The layout frame for signed-in pages (docs/03-design/responsive-layout.md):
 * - mobile (< 768px): sticky top app bar and bottom tab bar;
 * - tablet (768-1023px): icon rail that expands over the content, and the sticky content header;
 * - desktop (>= 1024px): grouped sidebar that collapses to the rail (remembered), and the sticky
 *   content header;
 * - print: the page content only, without any of the navigation.
 */
interface AppShellProps {
  children: ReactNode
  /** Trailing actions of the mobile top app bar, for example the user menu. */
  topBarActions?: ReactNode
  /** Replaces the app identity in the top app bar (mobile), for example the company switcher. */
  topBarIdentity?: ReactNode
  /** Replaces the app identity at the top of the sidebar or rail (tablet, desktop). */
  sidebarHeader?: (props: { expanded: boolean }) => ReactNode
  /**
   * The end of the content header (tablet, desktop), for example the notification bell and the user
   * menu. On mobile they belong in `topBarActions`.
   */
  headerActions?: ReactNode
  /** The search field (PLT-05), in the content header's free space after the toggle. */
  headerSearch?: ReactNode
}

export function AppShell({
  children,
  topBarActions,
  topBarIdentity,
  sidebarHeader,
  headerActions,
  headerSearch,
}: AppShellProps) {
  const { t } = useTranslation()
  const router = useRouter()
  const items = useNavItems()
  const navId = useId()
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
        navId={navId}
        header={sidebarHeader}
      />
      {overlay && (
        <button
          type="button"
          tabIndex={-1}
          aria-label={t('nav.collapse')}
          className="fixed inset-0 z-30 hidden cursor-default bg-black/30 md:block lg:hidden print:hidden"
          onClick={() => setTabletExpanded(false)}
        />
      )}
      <div
        className={cn(
          'flex min-h-dvh min-w-0 flex-col md:pl-(--rail-width)',
          !desktopCollapsed && 'lg:pl-(--sidebar-width)',
          'print:min-h-0 print:pl-0',
        )}
      >
        <TopAppBar actions={topBarActions} identity={topBarIdentity} />
        {/*
          The content header (owner decisions, 2026-12-09): it continues the sidebar's logo row and
          stays at the top while the page scrolls. The toggle starts it, in the same place whether
          the sidebar is open or the rail, and the search follows (PLT-05); the bell and the user
          menu end it. Side panels stick
          below it (--sticky-top). Under the tablet drawer's scrim (z-30).
        */}
        <header
          data-sticky-header=""
          className="sticky top-0 z-20 hidden border-b bg-background/95 pt-(--safe-top) backdrop-blur supports-backdrop-filter:bg-background/85 md:block print:hidden"
        >
          {/* The border is part of the 56 px, as in the sidebar header, so both lines meet. */}
          <div className="flex h-[calc(var(--app-bar-height)-1px)] items-center gap-2 px-page">
            {(isDesktop || !expanded) && (
              <SidebarToggle
                expanded={expanded}
                controls={navId}
                onToggle={toggleSidebar}
                // Lines the icon up with the page content below.
                className="-ml-3 lg:-ml-2"
              />
            )}
            {headerSearch && <div className="min-w-0 flex-1 lg:max-w-md">{headerSearch}</div>}
            {headerActions && (
              <div className="ml-auto flex shrink-0 items-center gap-1">{headerActions}</div>
            )}
          </div>
        </header>
        <OfflineBanner />
        <main
          id={MAIN_CONTENT_ID}
          tabIndex={-1}
          className="flex-1 pb-[calc(var(--tab-bar-height)+var(--safe-bottom))] outline-none md:pb-0 print:pb-0"
        >
          <div className="mx-auto w-full max-w-6xl px-page pt-5 pb-8 md:pt-6">{children}</div>
        </main>
      </div>
      <BottomTabBar items={items} />
    </div>
  )
}
