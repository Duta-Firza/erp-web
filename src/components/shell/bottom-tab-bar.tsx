import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import type { NavItem } from '@/app/navigation'
import { CountBadge } from '@/components/count-badge'

/** Mobile primary navigation (< 768px): fixed to the bottom, above the home indicator. */
export function BottomTabBar({ items: allItems }: { items: readonly NavItem[] }) {
  const { t } = useTranslation()
  const items = allItems.filter((item) => !item.desktopOnly)

  return (
    <nav
      aria-label={t('nav.label')}
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pr-(--safe-right) pb-(--safe-bottom) pl-(--safe-left) backdrop-blur supports-backdrop-filter:bg-background/85 md:hidden print:hidden"
    >
      <ul
        // The nav's 1px top border counts towards --tab-bar-height.
        className="grid h-[calc(var(--tab-bar-height)-1px)]"
        style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      >
        {items.map((item) => (
          <li key={item.id} className="flex min-w-0">
            <Link
              to={item.to}
              params={item.params}
              activeOptions={{ exact: item.exact }}
              className="group flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-lg text-xs font-medium text-muted-foreground transition-colors focus-visible:outline-offset-[-2px] data-[status=active]:text-primary"
            >
              <span className="relative flex h-8 w-full max-w-14 items-center justify-center rounded-full transition-colors group-data-[status=active]:bg-primary/10">
                <item.icon className="size-6" aria-hidden="true" />
                <CountBadge
                  count={item.badge ?? 0}
                  className="absolute top-0 left-1/2 ml-1.5 -translate-y-1"
                />
              </span>
              <span className="max-w-full truncate px-0.5 tracking-tight">
                {t(`nav.items.${item.tabLabel ?? item.id}`)}
                {(item.badge ?? 0) > 0 && (
                  <span className="sr-only">, {t('nav.badge', { count: item.badge })}</span>
                )}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
