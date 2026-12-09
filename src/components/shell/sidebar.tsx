import { Link } from '@tanstack/react-router'
import { PanelLeftCloseIcon, PanelLeftOpenIcon } from 'lucide-react'
import { type ReactNode, useId } from 'react'
import { useTranslation } from 'react-i18next'
import type { NavGroupId, NavItem } from '@/app/navigation'
import { BrandMark } from '@/components/brand-mark'
import { CountBadge } from '@/components/count-badge'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

interface SidebarProps {
  items: readonly NavItem[]
  /** Full width with labels and group names; otherwise the icon rail. */
  expanded: boolean
  /** Expanded over the content (tablet) rather than beside it (desktop). */
  overlay: boolean
  onToggle: () => void
  /** The signed-in user's menu, at the bottom. */
  account?: (props: { expanded: boolean }) => ReactNode
  /** Replaces the app mark and name at the top, for example with the company switcher. */
  header?: (props: { expanded: boolean }) => ReactNode
}

function groupItems(items: readonly NavItem[]) {
  const groups: { id: NavGroupId; items: NavItem[] }[] = []
  for (const item of items) {
    const group = groups.find((candidate) => candidate.id === item.group)
    if (group) group.items.push(item)
    else groups.push({ id: item.group, items: [item] })
  }
  return groups
}

/**
 * Tablet and desktop primary navigation (>= 768px). Tablet shows the icon rail, which expands over
 * the content; desktop shows the grouped sidebar, which collapses to the rail. The toggle sits next
 * to the logo or company switcher (owner decision, 2026-12-09): beside it in the sidebar, right
 * below it in the rail.
 */
export function Sidebar({ items, expanded, overlay, onToggle, account, header }: SidebarProps) {
  const { t } = useTranslation()
  const navId = useId()
  const groupLabelId = useId()
  const toggleLabel = expanded ? t('nav.collapse') : t('nav.expand')
  const toggle = (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="shrink-0 text-muted-foreground aria-expanded:bg-transparent"
          onClick={onToggle}
          aria-controls={navId}
          aria-expanded={expanded}
          aria-label={toggleLabel}
        >
          {expanded ? <PanelLeftCloseIcon /> : <PanelLeftOpenIcon />}
        </Button>
      </TooltipTrigger>
      <TooltipContent side={expanded ? 'bottom' : 'right'} sideOffset={8}>
        {toggleLabel}
      </TooltipContent>
    </Tooltip>
  )

  return (
    <aside
      data-expanded={expanded}
      className={cn(
        'fixed inset-y-0 left-0 z-40 hidden flex-col border-r bg-background pt-(--safe-top) pl-(--safe-left) transition-[width] duration-200 md:flex',
        expanded ? 'w-(--sidebar-width)' : 'w-(--rail-width)',
        overlay && 'shadow-xl',
      )}
    >
      <div
        className={cn(
          'flex h-(--app-bar-height) shrink-0 items-center gap-1 border-b',
          expanded ? (header ? 'pr-2 pl-3' : 'pr-2 pl-5') : 'justify-center',
        )}
      >
        <div className={cn('flex min-w-0 items-center gap-3', expanded && 'flex-1')}>
          {header ? (
            header({ expanded })
          ) : (
            <>
              <BrandMark />
              <span className={cn('truncate text-base font-semibold', !expanded && 'sr-only')}>
                {t('app.name')}
              </span>
            </>
          )}
        </div>
        {expanded && toggle}
      </div>
      {!expanded && <div className="flex shrink-0 justify-center px-3 pt-3">{toggle}</div>}

      <nav id={navId} aria-label={t('nav.label')} className="flex-1 overflow-y-auto p-3">
        {groupItems(items.filter((item) => !item.mobileOnly)).map((group, index) => (
          <div key={group.id}>
            <div
              id={`${groupLabelId}-${group.id}`}
              className={cn(
                'px-3 pt-4 pb-2 text-xs font-medium text-muted-foreground',
                index === 0 && 'pt-1',
                !expanded && 'sr-only',
              )}
            >
              {t(`nav.groups.${group.id}`)}
            </div>
            {!expanded && index > 0 && <div aria-hidden="true" className="mx-2 my-3 border-t" />}
            <ul aria-labelledby={`${groupLabelId}-${group.id}`} className="flex flex-col gap-1">
              {group.items.map((item) => (
                <li key={item.id}>
                  <SidebarLink item={item} expanded={expanded} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      {account && (
        <div
          className={cn('flex shrink-0 flex-col gap-1 border-t p-3', !expanded && 'items-center')}
        >
          {account({ expanded })}
        </div>
      )}
    </aside>
  )
}

function SidebarLink({ item, expanded }: { item: NavItem; expanded: boolean }) {
  const { t } = useTranslation()
  const label = t(`nav.items.${item.id}`)

  const link = (
    <Link
      to={item.to}
      params={item.params}
      activeOptions={{ exact: item.exact }}
      className={cn(
        'flex h-11 items-center gap-3 rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors not-data-[status=active]:hover:bg-accent not-data-[status=active]:hover:text-accent-foreground data-[status=active]:bg-primary/10 data-[status=active]:text-primary lg:h-10',
        !expanded && 'justify-center px-0',
      )}
    >
      <span className="relative flex shrink-0">
        <item.icon className="size-5 shrink-0" aria-hidden="true" />
        {!expanded && <CountBadge count={item.badge ?? 0} className="absolute -top-2 -right-3" />}
      </span>
      <span className={cn('truncate', !expanded && 'sr-only')}>
        {label}
        {(item.badge ?? 0) > 0 && (
          <span className="sr-only">, {t('nav.badge', { count: item.badge })}</span>
        )}
      </span>
      {expanded && <CountBadge count={item.badge ?? 0} className="ml-auto" />}
    </Link>
  )

  if (expanded) return link
  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right" sideOffset={8}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}
