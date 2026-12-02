import { CircleAlertIcon } from 'lucide-react'
import { Slot } from 'radix-ui'
import { type ReactElement, useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

interface FormFieldProps {
  label: string
  /** Help text under the control. */
  description?: string
  /** Validation message. Marks the control invalid and is attached to it. */
  error?: string
  required?: boolean
  /** Defaults to a generated id. */
  id?: string
  /** IDs of more help next to the field (for example a password checklist), read with it. */
  describedBy?: string
  /** One control: Input, Textarea or NativeSelect. It receives the id and ARIA attributes. */
  children: ReactElement
  className?: string
}

/**
 * Label, control, help text and error, wired together: the label targets the control, and the help
 * text and error are attached with aria-describedby and aria-errormessage. Works with any form
 * library (react-hook-form arrives with the first real form).
 */
export function FormField({
  label,
  description,
  error,
  required,
  id,
  describedBy: extraDescribedBy,
  children,
  className,
}: FormFieldProps) {
  const { t } = useTranslation()
  const generatedId = useId()
  const fieldId = id ?? generatedId
  const descriptionId = description ? `${fieldId}-description` : undefined
  const errorId = error ? `${fieldId}-error` : undefined
  const describedBy =
    [descriptionId, extraDescribedBy, errorId].filter(Boolean).join(' ') || undefined

  return (
    <div className={cn('grid gap-2', className)} data-invalid={error ? true : undefined}>
      <Label htmlFor={fieldId}>
        {label}
        {required && (
          <>
            <span aria-hidden="true" className="text-destructive">
              *
            </span>
            <span className="sr-only">({t('form.required')})</span>
          </>
        )}
      </Label>
      <Slot.Root
        id={fieldId}
        aria-describedby={describedBy}
        aria-invalid={error ? true : undefined}
        aria-errormessage={errorId}
        aria-required={required || undefined}
      >
        {children}
      </Slot.Root>
      {description && (
        <p id={descriptionId} className="text-sm text-muted-foreground">
          {description}
        </p>
      )}
      {error && (
        <p id={errorId} className="flex items-start gap-1.5 text-sm font-medium text-destructive">
          <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  )
}
