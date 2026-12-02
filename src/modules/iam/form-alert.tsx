import { CircleAlertIcon } from 'lucide-react'
import { type Ref, useCallback, useRef, useState } from 'react'

interface FormAlertProps {
  message: string
  ref?: Ref<HTMLDivElement>
}

/** An error about the whole form (not one field), above its fields. */
export function FormAlert({ message, ref }: FormAlertProps) {
  return (
    <div
      ref={ref}
      role="alert"
      tabIndex={-1}
      className="flex items-start gap-2 rounded-lg bg-destructive/12 px-3 py-2.5 text-sm font-medium text-destructive outline-none"
    >
      <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </div>
  )
}

/**
 * State for a FormAlert: `show` sets the message and moves focus to it, so screen-reader users
 * hear it right away (pass `focus: false` when focus moves to a field instead); `clear` removes it.
 */
export function useFormAlert() {
  const [message, setMessage] = useState<string>()
  const ref = useRef<HTMLDivElement>(null)
  const show = useCallback((next: string, { focus = true }: { focus?: boolean } = {}) => {
    setMessage(next)
    if (focus) requestAnimationFrame(() => ref.current?.focus())
  }, [])
  const clear = useCallback(() => setMessage(undefined), [])
  return { message, ref, show, clear }
}
