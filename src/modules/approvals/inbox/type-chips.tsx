import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { useListApprovalRequestTypes } from '@/api/generated/endpoints/approvals/approvals'
import type { ApprovalRequestType } from '@/api/generated/model'
import { cn } from '@/lib/utils'
import { requestTypeLabel } from '../labels'
import { REQUEST_TYPES_STALE_TIME } from './inbox-queries'

interface TypeChipsProps {
  value: ApprovalRequestType | undefined
  onChange: (type: ApprovalRequestType | undefined) => void
  /** Counts per type ("Cuti (3)"), in the "Menunggu" view. */
  counts?: ReadonlyMap<string, number>
  className?: string
}

/**
 * The type filter (APR-02): "Semua" and each registered request type as chips on native radios,
 * with their counts where known ("Cuti (3)"). 44 px tall below 1024 px.
 */
export function TypeChips({ value, onChange, counts, className }: TypeChipsProps) {
  const { t } = useTranslation('approvals')
  const name = useId()
  const types = useListApprovalRequestTypes({ query: { staleTime: REQUEST_TYPES_STALE_TIME } })
  const total = counts ? [...counts.values()].reduce((sum, count) => sum + count, 0) : undefined
  const options: { value: ApprovalRequestType | undefined; label: string }[] = [
    {
      value: undefined,
      label: total === undefined ? t('inbox.allTypes') : t('inbox.allTypesCount', { count: total }),
    },
    ...(types.data ?? [])
      .filter((entry) => entry.type !== 'test_request')
      .map((entry) => {
        const count = counts?.get(entry.type)
        const label = requestTypeLabel(t, entry.type)
        return {
          value: entry.type,
          label: count === undefined ? label : t('inbox.typeCount', { type: label, count }),
        }
      }),
  ]
  return (
    <fieldset className={cn('min-w-0', className)}>
      <legend className="sr-only">{t('inbox.typeFilter')}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option.value ?? 'all'}
            className="inline-flex min-h-11 cursor-pointer items-center rounded-full border px-3 text-sm font-medium text-muted-foreground transition-colors select-none hover:bg-accent has-checked:border-primary has-checked:bg-primary/10 has-checked:text-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring lg:min-h-8"
          >
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={option.value === value}
              onChange={() => onChange(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
