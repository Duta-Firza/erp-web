import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

/** The length of a TOTP code (OPS-05, RFC 6238 with 6 digits). */
export const OTP_LENGTH = 6

interface OtpInputProps
  extends Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'type' | 'maxLength'> {
  value: string
  /** The digits only: spaces, dashes and letters from a paste are dropped. */
  onValueChange: (value: string) => void
  /** Called once the sixth digit is entered (typed, pasted or autofilled). */
  onComplete?: (code: string) => void
}

/**
 * A one-time code field (OPS-05): one `<input>`, not six boxes, so paste and the browser's or the
 * phone's one-time-code autofill work. Numeric keyboard, 44 px tall at every width, and it calls
 * `onComplete` at six digits so the form can send itself. Works inside FormField (id and ARIA).
 */
export function OtpInput({ value, onValueChange, onComplete, className, ...props }: OtpInputProps) {
  return (
    <input
      type="text"
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="[0-9]*"
      spellCheck={false}
      autoCorrect="off"
      maxLength={OTP_LENGTH + 4}
      {...props}
      value={value}
      onChange={(event) => {
        const digits = event.target.value.replace(/\D/g, '').slice(0, OTP_LENGTH)
        onValueChange(digits)
        if (digits.length === OTP_LENGTH && digits !== value) onComplete?.(digits)
      }}
      className={cn(
        'h-11 w-full min-w-0 rounded-md border border-input bg-transparent px-3 text-center font-mono text-xl tracking-[0.5em] tabular-nums shadow-xs transition-[color,box-shadow] outline-none placeholder:tracking-normal placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-1 aria-invalid:ring-destructive dark:bg-input/30',
        className,
      )}
    />
  )
}
