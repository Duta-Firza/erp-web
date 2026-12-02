import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * The primary action of a form or detail page. On mobile it is fixed above the bottom tab bar
 * (never behind it) with full-width buttons, and a spacer keeps the content above it scrollable.
 * From 768px it sits inline at the end of the content, aligned right.
 */
export function StickyActionBar({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <>
      <div aria-hidden="true" className="h-(--action-bar-height) md:hidden" />
      <div
        className={cn(
          'fixed inset-x-0 bottom-[calc(var(--tab-bar-height)+var(--safe-bottom))] z-30 flex gap-2 border-t bg-background/95 px-page py-4 backdrop-blur *:flex-1 supports-backdrop-filter:bg-background/85',
          'md:static md:mt-8 md:justify-end md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none md:*:flex-none',
          className,
        )}
      >
        {children}
      </div>
    </>
  )
}
