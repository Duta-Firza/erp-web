import { type CSSProperties, useState } from 'react'
import { cn } from '@/lib/utils'

const sizes = {
  xs: 'size-6 text-[0.625rem]',
  sm: 'size-8 text-xs',
  md: 'size-10 text-sm',
  lg: 'size-14 text-lg',
  xl: 'size-16 text-xl',
} as const

/** Up to two initials from a name: "Duta Firza Group" → "DF", "admin" → "A". */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const letters = words.length > 1 ? [words[0], words[1]] : [words[0]]
  return letters
    .map((word) => (word ? Array.from(word)[0] : ''))
    .join('')
    .toLocaleUpperCase()
}

interface AvatarProps {
  /** The person's or organisation's name. Used for the initials and as the image's alt text. */
  name: string
  /** An image (photo or logo). Falls back to the initials when missing or broken. */
  src?: string | null
  /**
   * Called once when the image fails to load. Presigned image URLs (PLT-02) expire after five
   * minutes: refetch the data that carries the URL here, and the new URL is tried again.
   */
  onImageError?: () => void
  /** Overrides the initials, for example a company code. */
  initials?: string
  /** A brand colour (`#RRGGBB`) shown as a ring: an identity cue only, never a fill. */
  ringColor?: string | null
  size?: keyof typeof sizes
  /** Hide from assistive technology when the name is already next to it. */
  decorative?: boolean
  className?: string
}

/** A person's photo or a logo, with initials as the fallback. */
export function Avatar({
  name,
  src,
  onImageError,
  initials,
  ringColor,
  size = 'md',
  decorative = false,
  className,
}: AvatarProps) {
  // The URL that failed, so a new URL (for example a refreshed presigned one) is tried again.
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null)
  const showImage = Boolean(src) && src !== brokenSrc
  // The whole avatar is one image named after its owner, unless it only decorates a visible name.
  const a11y = decorative
    ? ({ 'aria-hidden': true } as const)
    : ({ role: 'img', 'aria-label': name } as const)
  const style: CSSProperties | undefined = ringColor
    ? { boxShadow: `0 0 0 2px var(--background), 0 0 0 4px ${ringColor}` }
    : undefined

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted font-semibold text-muted-foreground select-none',
        sizes[size],
        className,
      )}
      style={style}
      {...a11y}
    >
      {showImage ? (
        <img
          src={src ?? undefined}
          alt=""
          className="size-full object-cover"
          onError={() => {
            setBrokenSrc(src ?? null)
            onImageError?.()
          }}
        />
      ) : (
        <span aria-hidden="true">{initials ?? initialsOf(name)}</span>
      )}
    </span>
  )
}
