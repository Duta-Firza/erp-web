import { SearchIcon } from 'lucide-react'
import { lazy, Suspense, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'

/*
 * The global search (PLT-05): a field in the content header from 768 px, an icon in the phone's top
 * app bar, and ⌘K / Ctrl+K anywhere. It finds where to go: a page ("Menu"), a colleague of the
 * active company ("Rekan kerja", the directory endpoint) or a Bantuan article. Queries are never
 * stored, logged or reported; only the colleague search leaves the device.
 */

const loadDialog = () => import('./search-dialog')
const SearchDialog = lazy(loadDialog)

/** Starts loading the search before it opens (hover, focus), so it opens at once. */
export function preloadSearch(): void {
  void loadDialog()
}

interface NavigatorWithUserAgentData extends Navigator {
  userAgentData?: { platform?: string }
}

/** macOS and iOS show ⌘K; everything else shows Ctrl K. */
export function isApplePlatform(): boolean {
  const nav = navigator as NavigatorWithUserAgentData
  return /mac|iphone|ipad|ipod/i.test(nav.userAgentData?.platform ?? nav.platform ?? '')
}

/** ⌘K or Ctrl+K, without other modifiers. `code` keeps it working on non-Latin layouts. */
export function isSearchShortcut(event: globalThis.KeyboardEvent): boolean {
  return (
    (event.metaKey || event.ctrlKey) &&
    !event.altKey &&
    !event.shiftKey &&
    (event.code === 'KeyK' || event.key.toLowerCase() === 'k')
  )
}

function otherDialogOpen(): boolean {
  return (
    document.querySelector(
      '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]',
    ) !== null
  )
}

/**
 * ⌘K / Ctrl+K opens the search from any page, and closes it again. It does nothing while another
 * dialog is open. It works in text fields too, since the shortcut types nothing.
 */
export function useSearchShortcut(open: boolean, onOpenChange: (open: boolean) => void): void {
  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (!isSearchShortcut(event) || event.repeat) return
      if (!open && otherDialogOpen()) return
      event.preventDefault()
      onOpenChange(!open)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onOpenChange])
}

function shortcutLabel(): { visible: string; aria: string } {
  return isApplePlatform()
    ? { visible: '⌘K', aria: 'Meta+K' }
    : { visible: 'Ctrl K', aria: 'Control+K' }
}

/** The search field in the content header (768 px and up). It opens the search. */
export function SearchField({ onOpen }: { onOpen: () => void }) {
  const { t } = useTranslation()
  const shortcut = shortcutLabel()
  return (
    <button
      type="button"
      onClick={onOpen}
      onPointerEnter={preloadSearch}
      onFocus={preloadSearch}
      aria-keyshortcuts={shortcut.aria}
      className="flex h-11 w-full min-w-0 items-center gap-2 rounded-md border bg-muted/50 px-3 lg:h-10 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      <SearchIcon className="size-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate text-left">{t('globalSearch.placeholder')}</span>
      {/* Hidden from the accessible name: `aria-keyshortcuts` tells it instead. */}
      <span aria-hidden="true" className="hidden shrink-0 lg:inline-block">
        <kbd className="rounded border bg-background px-1.5 py-0.5 font-sans text-xs font-medium">
          {shortcut.visible}
        </kbd>
      </span>
    </button>
  )
}

/** The search icon in the phone's top app bar, before the bell. */
export function SearchButton({ onOpen }: { onOpen: () => void }) {
  const { t } = useTranslation()
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="size-11"
      onClick={onOpen}
      onPointerDown={preloadSearch}
      onFocus={preloadSearch}
      aria-keyshortcuts={shortcutLabel().aria}
    >
      <SearchIcon className="size-5" aria-hidden="true" />
      <span className="sr-only">{t('globalSearch.open')}</span>
    </Button>
  )
}

interface GlobalSearchProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

/**
 * The search itself, loaded on first use so the shell stays light: a full-screen sheet on phones,
 * and a dialog near the top from 768 px. Each opening starts empty.
 */
export function GlobalSearch({ open, onOpenChange }: GlobalSearchProps) {
  const [mounted, setMounted] = useState(open)
  useEffect(() => {
    if (open) setMounted(true)
  }, [open])
  if (!mounted) return null
  return (
    <Suspense fallback={null}>
      <SearchDialog open={open} onOpenChange={onOpenChange} />
    </Suspense>
  )
}
