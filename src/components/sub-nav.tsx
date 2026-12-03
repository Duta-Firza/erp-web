import { Link, type LinkProps } from '@tanstack/react-router'
import type { LucideIcon } from 'lucide-react'

export interface SubNavItem {
  id: string
  label: string
  to: LinkProps['to']
  params?: LinkProps['params']
  icon?: LucideIcon
  /** Active only on this exact path (the section's first page). */
  exact?: boolean
}

interface SubNavProps {
  /** The navigation's accessible name, for example "Bagian absensi". */
  label: string
  items: readonly SubNavItem[]
}

/**
 * Sub-pages of a section (Absensi: Saya, Tim, Laporan): links styled like a segmented control,
 * full width on phones with 44 px targets. Rendered only when there is more than one page.
 */
export function SubNav({ label, items }: SubNavProps) {
  if (items.length < 2) return null
  return (
    <nav aria-label={label} className="mb-6">
      <ul className="flex w-full rounded-lg bg-muted p-1 md:w-fit">
        {items.map((item) => (
          <li key={item.id} className="flex min-w-0 flex-1 md:flex-none">
            <Link
              to={item.to}
              params={item.params}
              activeOptions={{ exact: item.exact, includeSearch: false }}
              className="flex min-h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-md px-3 py-1 text-center text-sm leading-tight font-medium text-muted-foreground transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-[status=active]:bg-background data-[status=active]:text-foreground data-[status=active]:shadow-sm lg:min-h-9"
            >
              {item.icon && <item.icon className="size-4 shrink-0" aria-hidden="true" />}
              <span className="truncate">{item.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
