import { cn } from '@/lib/utils'

/**
 * The placeholder app mark (the same artwork as public/favicon.svg). Decorative: always place the
 * app or company name next to it. Fixed brand colours, so it reads the same in both themes.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 512 512"
      aria-hidden="true"
      focusable="false"
      className={cn('size-8 shrink-0', className)}
    >
      <rect width="512" height="512" rx="112" fill="#155dfc" />
      <path
        fill="#ffffff"
        fillRule="evenodd"
        d="M106 152h94c63 0 102 44 102 104s-39 104-102 104h-94zm48 48v112h42c37 0 58-22 58-56s-21-56-58-56z"
      />
      <path fill="#ffffff" d="M326 152h80v46h-32v36h24v44h-24v82h-48z" />
    </svg>
  )
}
