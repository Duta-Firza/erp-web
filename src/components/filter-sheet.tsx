import { ListFilterIcon, XIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { Button } from '@/components/ui/button'

interface FilterSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** How many filters are active, shown on the trigger. */
  activeCount: number
  /** The filter controls. */
  children: ReactNode
  onApply: () => void
  onReset: () => void
}

/**
 * Filters on mobile: a "Filter" button (with the number of active filters) that opens a bottom
 * sheet. On desktop the same controls sit inline in a filter bar instead.
 */
export function FilterSheet({
  open,
  onOpenChange,
  activeCount,
  children,
  onApply,
  onReset,
}: FilterSheetProps) {
  const { t } = useTranslation()
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('filters.title')}
      trigger={
        <Button type="button" variant="outline">
          <ListFilterIcon aria-hidden="true" />
          {t('filters.button')}
          {activeCount > 0 && (
            <span className="ml-0.5 inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs text-primary-foreground tabular-nums">
              <span className="sr-only">{t('filters.activeCount', { count: activeCount })}</span>
              <span aria-hidden="true">{activeCount}</span>
            </span>
          )}
        </Button>
      }
      footer={
        <>
          <Button type="button" variant="outline" onClick={onReset}>
            {t('filters.reset')}
          </Button>
          <Button type="button" onClick={onApply}>
            {t('filters.apply')}
          </Button>
        </>
      }
    >
      <div className="grid gap-6">{children}</div>
    </ResponsiveDialog>
  )
}

export interface FilterChip {
  id: string
  /** For example "Status: Diarsipkan". */
  label: string
  onRemove: () => void
}

/** The active filters as removable chips, under the search field. */
export function FilterChips({ chips }: { chips: readonly FilterChip[] }) {
  const { t } = useTranslation()
  if (chips.length === 0) return null
  return (
    <ul aria-label={t('filters.active')} className="flex flex-wrap gap-2">
      {chips.map((chip) => (
        <li key={chip.id}>
          <button
            type="button"
            onClick={chip.onRemove}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-primary/10 px-3 text-sm font-medium text-primary lg:min-h-8"
          >
            {chip.label}
            <XIcon className="size-4" aria-hidden="true" />
            <span className="sr-only">{t('filters.remove')}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}
