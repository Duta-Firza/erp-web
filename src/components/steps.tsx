import { CheckIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

interface StepsProps {
  /** The list's accessible name, for example "Langkah impor". */
  label: string
  steps: readonly string[]
  /** Zero-based index of the current step; earlier steps show as done. */
  current: number
}

/**
 * Where a multi-step flow is (for example the employee import): numbered steps with the current
 * one marked `aria-current="step"` and finished ones ticked. It wraps on narrow screens.
 */
export function Steps({ label, steps, current }: StepsProps) {
  return (
    <ol aria-label={label} className="flex flex-wrap items-center gap-x-3 gap-y-2">
      {steps.map((step, index) => {
        const done = index < current
        const active = index === current
        return (
          <li
            key={step}
            aria-current={active ? 'step' : undefined}
            className={cn(
              'flex items-center gap-2 text-sm',
              active ? 'font-semibold text-foreground' : 'text-muted-foreground',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                done && 'bg-success/12 text-success',
                active && 'bg-primary text-primary-foreground',
                !done && !active && 'bg-muted text-muted-foreground',
              )}
            >
              {done ? <CheckIcon className="size-3.5" /> : index + 1}
            </span>
            {step}
            {index < steps.length - 1 && (
              <span aria-hidden="true" className="ml-1 hidden h-px w-6 bg-border sm:block" />
            )}
          </li>
        )
      })}
    </ol>
  )
}
