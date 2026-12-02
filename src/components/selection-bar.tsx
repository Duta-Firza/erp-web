import { XIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface SelectionBarProps {
  /** How many items are selected. */
  count: number
  /** Ends the selection (clears it, or leaves the select mode on mobile). */
  onClear: () => void
  /** The bulk actions, for example "Undang". */
  children: ReactNode
  className?: string
}

/**
 * The bulk actions for the selected rows of a list (IAM-03). On mobile it sits fixed above the
 * tab bar, like StickyActionBar, with a spacer so the last rows stay reachable. From 768px it
 * floats at the bottom of the content while the list scrolls. The count is a live region, so
 * screen-reader users hear the selection change.
 */
export function SelectionBar({ count, onClear, children, className }: SelectionBarProps) {
  const { t } = useTranslation()
  return (
    <>
      <div aria-hidden="true" className="h-(--action-bar-height) md:hidden" />
      <section
        aria-label={t('selection.label')}
        className={cn(
          'fixed inset-x-0 bottom-[calc(var(--tab-bar-height)+var(--safe-bottom))] z-30 flex items-center gap-2 border-t bg-background/95 px-page py-4 backdrop-blur supports-backdrop-filter:bg-background/85',
          'md:sticky md:inset-x-auto md:bottom-4 md:mt-4 md:rounded-xl md:border md:bg-popover md:px-4 md:py-3 md:shadow-lg md:supports-backdrop-filter:bg-popover',
          className,
        )}
      >
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t('selection.clear')}
          onClick={onClear}
        >
          <XIcon aria-hidden="true" />
        </Button>
        <p aria-live="polite" className="min-w-0 flex-1 truncate text-sm font-medium tabular-nums">
          {t('selection.count', { count })}
        </p>
        <div className="flex shrink-0 gap-2">{children}</div>
      </section>
    </>
  )
}
