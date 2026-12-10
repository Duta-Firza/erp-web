import { Link, useRouterState } from '@tanstack/react-router'
import { ArrowRightIcon, BookOpenIcon, RotateCwIcon, SearchIcon } from 'lucide-react'
import {
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { useListDirectory } from '@/api/generated/endpoints/directory/directory'
import { navAreaOf, useActiveCompany } from '@/app/navigation'
import { Avatar } from '@/components/avatar'
import { EmptyState } from '@/components/empty-state'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { useLazyNamespace } from '@/i18n/lazy-namespaces'
import { useDebouncedValue } from '@/lib/use-debounced-value'
import { useOnlineStatus } from '@/lib/use-online-status'
import { cn } from '@/lib/utils'
import { articleKey } from '@/modules/help/article-view'
import { MIN_QUERY_LENGTH, searchHelp } from '@/modules/help/help-search'
import { useHelpIndex } from '@/modules/help/use-help-index'
import { useCan } from '@/modules/iam/permissions'
import { buildMenuIndex, type SearchTarget, searchMenu } from './menu-search'
import { useMenuEntries } from './use-menu-entries'

/*
 * The global search (PLT-05): a field in the content header from 768 px, an icon in the phone's top
 * app bar, and ⌘K / Ctrl+K anywhere. It finds where to go: a page ("Menu"), a colleague of the
 * active company ("Rekan kerja", the directory endpoint) or a Bantuan article. Queries are never
 * stored, logged or reported; only the colleague search leaves the device.
 */

/** At most this many results per group. */
const GROUP_LIMIT = 5
/** The colleague search waits for a pause in typing. */
const PEOPLE_DELAY_MS = 250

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
 * The search itself: a full-screen sheet on phones, and a dialog near the top from 768 px. Each
 * opening starts empty.
 */
export function GlobalSearch({ open, onOpenChange }: GlobalSearchProps) {
  const { t } = useTranslation()
  const close = useCallback(() => onOpenChange(false), [onOpenChange])
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        className="top-0 flex h-dvh max-h-dvh flex-col gap-0 overflow-hidden rounded-none p-0 pt-(--safe-top) pb-(--safe-bottom) md:top-[12dvh] md:h-auto md:max-h-[min(36rem,76dvh)] md:max-w-xl md:translate-y-0 md:rounded-2xl md:p-0"
      >
        <DialogTitle className="sr-only">{t('globalSearch.title')}</DialogTitle>
        <SearchPanel onClose={close} />
      </DialogContent>
    </Dialog>
  )
}

type SearchOption =
  | { key: string; kind: 'link'; target: SearchTarget; content: ReactNode }
  | { key: string; kind: 'action'; onSelect: () => void; content: ReactNode }

interface SearchSection {
  key: 'menu' | 'people' | 'help'
  label: string
  options: SearchOption[]
  /** A line of text under the heading: searching, offline or an error. */
  note?: string
}

function OptionRow({
  icon,
  title,
  detail,
  detailBelow = false,
}: {
  icon: ReactNode
  title: string
  detail?: string
  detailBelow?: boolean
}) {
  return (
    <>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground [&_svg]:size-4">
        {icon}
      </span>
      <span
        className={cn(
          'min-w-0 flex-1',
          detailBelow ? 'grid' : 'flex items-baseline justify-between gap-3',
        )}
      >
        <span className="truncate font-medium">{title}</span>
        {/* A text node, so the accessible name reads "Pengguna Kelola grup", not run together. */}
        {detail && ' '}
        {detail && <span className="truncate text-xs text-muted-foreground">{detail}</span>}
      </span>
    </>
  )
}

/** The colleagues of the active company matching the query (PPL-03 visibility), or why not. */
function usePeopleSearch(query: string) {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const company = useActiveCompany()
  const can = useCan()
  const online = useOnlineStatus()
  const allowed =
    navAreaOf(pathname) === 'app' &&
    company !== undefined &&
    can('people.directory.read', company.id)
  const current = query.trim()
  const term = useDebouncedValue(current, PEOPLE_DELAY_MS)
  const searching = allowed && current.length >= MIN_QUERY_LENGTH
  const result = useListDirectory(
    { query: term, limit: GROUP_LIMIT },
    {
      query: {
        enabled: searching && online && term.length >= MIN_QUERY_LENGTH,
        retry: false,
        staleTime: 30_000,
      },
    },
  )
  // An answer for an older query is never shown.
  const settled = term === current
  return {
    company,
    allowed,
    searching,
    online,
    loading: settled ? result.isPending : true,
    error: settled && result.isError,
    people: settled ? (result.data?.data ?? []) : [],
    retry: () => void result.refetch(),
  }
}

function SearchPanel({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const { t: tHelp } = useTranslation('help')
  const [query, setQuery] = useState('')
  const [activeKey, setActiveKey] = useState<string>()
  const listboxId = useId()
  const optionId = (key: string) => `${listboxId}-${key.replace(/[^\w-]/g, '_')}`

  const { entries, suggestions } = useMenuEntries()
  const menuIndex = useMemo(() => buildMenuIndex(entries), [entries])
  const { state: helpState } = useLazyNamespace('help')
  const helpIndex = useHelpIndex(helpState === 'ready')
  const people = usePeopleSearch(query)
  const typed = query.trim() !== ''

  const sections = ((): SearchSection[] => {
    const menuResults = typed ? searchMenu(menuIndex, query, GROUP_LIMIT) : suggestions
    const result: SearchSection[] = []
    if (menuResults.length > 0) {
      result.push({
        key: 'menu',
        label: t('globalSearch.groups.menu'),
        options: menuResults.map((entry) => ({
          key: entry.key,
          kind: 'link',
          target: entry.target,
          content: (
            <OptionRow
              icon={<entry.icon aria-hidden="true" />}
              title={entry.label}
              detail={entry.context}
            />
          ),
        })),
      })
    }
    if (people.searching && people.company) {
      const label = t('globalSearch.groups.people')
      const code = people.company.code.toLowerCase()
      if (!people.online) {
        result.push({ key: 'people', label, options: [], note: t('globalSearch.peopleOffline') })
      } else if (people.error) {
        result.push({
          key: 'people',
          label,
          note: t('globalSearch.peopleError'),
          options: [
            {
              key: 'people:retry',
              kind: 'action',
              onSelect: people.retry,
              content: (
                <OptionRow icon={<RotateCwIcon aria-hidden="true" />} title={t('actions.retry')} />
              ),
            },
          ],
        })
      } else if (people.loading) {
        result.push({ key: 'people', label, options: [], note: t('globalSearch.peopleLoading') })
      } else if (people.people.length > 0) {
        result.push({
          key: 'people',
          label,
          options: [
            ...people.people.map(
              (person): SearchOption => ({
                key: `person:${person.employeeId}`,
                kind: 'link',
                target: {
                  to: '/$company/directory/$employeeId',
                  params: { company: code, employeeId: person.employeeId },
                },
                content: (
                  <OptionRow
                    icon={
                      <Avatar name={person.fullName} src={person.avatarUrl} size="sm" decorative />
                    }
                    title={person.fullName}
                    detail={person.primaryPosition?.title}
                    detailBelow
                  />
                ),
              }),
            ),
            {
              key: 'people:all',
              kind: 'link',
              target: {
                to: '/$company/directory',
                params: { company: code },
                search: { q: query.trim() },
              },
              content: (
                <OptionRow
                  icon={<ArrowRightIcon aria-hidden="true" />}
                  title={t('globalSearch.seeAllPeople')}
                />
              ),
            },
          ],
        })
      }
    }
    const articles = typed ? searchHelp(helpIndex, query).slice(0, GROUP_LIMIT) : []
    if (articles.length > 0) {
      result.push({
        key: 'help',
        label: t('globalSearch.groups.help'),
        options: articles.map((article) => ({
          key: `help:${article.id}`,
          kind: 'link',
          target: { to: '/help/$articleId', params: { articleId: article.id } },
          content: (
            <OptionRow
              icon={<BookOpenIcon aria-hidden="true" />}
              title={tHelp(articleKey(article.id, 'title'))}
              detail={tHelp(articleKey(article.id, 'summary'))}
              detailBelow
            />
          ),
        })),
      })
    }
    return result
  })()

  const options = sections.flatMap((section) => section.options)
  const active = options.find((option) => option.key === activeKey) ?? options[0]
  const empty = typed && sections.length === 0

  const activeId = active ? optionId(active.key) : undefined
  // The active option stays in view while the keyboard moves it.
  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView?.({ block: 'nearest' })
  }, [activeId])

  const choose = (option: SearchOption) => {
    if (option.kind === 'action') {
      option.onSelect()
      return
    }
    // The link navigates and closes the search (its onClick).
    document.getElementById(optionId(option.key))?.click()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (options.length === 0 || !active) return
    const index = options.indexOf(active)
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      const next = options[(index + step + options.length) % options.length]
      if (next) setActiveKey(next.key)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      choose(active)
    }
  }

  const count = options.filter((option) => option.kind === 'link').length

  return (
    <>
      <div className="flex shrink-0 items-center gap-2 border-b pr-2 pl-4 md:pr-4">
        <SearchIcon className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <input
          type="search"
          role="combobox"
          aria-label={t('globalSearch.placeholder')}
          aria-expanded={options.length > 0}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={activeId}
          placeholder={t('globalSearch.placeholder')}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setActiveKey(undefined)
          }}
          onKeyDown={onKeyDown}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          className="h-14 min-w-0 flex-1 bg-transparent text-base text-ellipsis outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
        />
        <Button type="button" variant="ghost" className="md:hidden" onClick={onClose}>
          {t('actions.cancel')}
        </Button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
        {empty ? (
          <EmptyState
            illustration="search"
            illustrationSize="sm"
            className="border-0 py-8"
            title={t('globalSearch.emptyTitle', { query: query.trim() })}
            description={t('globalSearch.emptyDescription')}
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button asChild variant="outline">
                  <Link to="/help" onClick={onClose}>
                    {t('globalSearch.openHelp')}
                  </Link>
                </Button>
                {people.allowed && people.company && (
                  <Button asChild variant="outline">
                    <Link
                      to="/$company/directory"
                      params={{ company: people.company.code.toLowerCase() }}
                      onClick={onClose}
                    >
                      {t('globalSearch.openDirectory')}
                    </Link>
                  </Button>
                )}
              </div>
            }
          />
        ) : (
          <div id={listboxId} role="listbox" aria-label={t('globalSearch.listLabel')}>
            {sections.map((section) => (
              // biome-ignore lint/a11y/useSemanticElements: a listbox groups its options with role="group", not a fieldset
              <div
                key={section.key}
                role="group"
                aria-labelledby={`${listboxId}-${section.key}`}
                className="pb-2"
              >
                <div
                  id={`${listboxId}-${section.key}`}
                  className="px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground"
                >
                  {section.label}
                </div>
                {section.note && (
                  <div className="px-2 py-2 text-sm text-muted-foreground">{section.note}</div>
                )}
                {section.options.map((option) => {
                  const selected = option === active
                  const className = cn(
                    'flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-left text-sm outline-none',
                    selected && 'bg-accent text-accent-foreground',
                  )
                  const onMouseMove = () => !selected && setActiveKey(option.key)
                  // Options are never focused: the input keeps focus and points at the active one.
                  return option.kind === 'link' ? (
                    <Link
                      key={option.key}
                      {...option.target}
                      id={optionId(option.key)}
                      role="option"
                      aria-selected={selected}
                      tabIndex={-1}
                      className={className}
                      onMouseMove={onMouseMove}
                      onClick={onClose}
                    >
                      {option.content}
                    </Link>
                  ) : (
                    // biome-ignore lint/a11y/useKeyWithClickEvents: the input's Enter chooses it (combobox)
                    <div
                      key={option.key}
                      id={optionId(option.key)}
                      role="option"
                      aria-selected={selected}
                      tabIndex={-1}
                      className={className}
                      onMouseMove={onMouseMove}
                      onClick={option.onSelect}
                    >
                      {option.content}
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        )}
        <p className="sr-only" role="status">
          {typed && !empty ? t('globalSearch.results', { count }) : ''}
        </p>
      </div>

      <div className="hidden shrink-0 items-center gap-4 border-t px-4 py-2 text-xs text-muted-foreground lg:flex">
        <Hint keys="↑↓" label={t('globalSearch.hints.move')} />
        <Hint keys="↵" label={t('globalSearch.hints.open')} />
        <Hint keys="Esc" label={t('globalSearch.hints.close')} />
      </div>
    </>
  )
}

function Hint({ keys, label }: { keys: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <kbd className="rounded border bg-muted px-1.5 py-0.5 font-sans font-medium">{keys}</kbd>
      {label}
    </span>
  )
}
