import { useId } from 'react'
import { BiloDefs, BiloProvider } from '@/components/bilo/defs'
import { BILO_COLORS } from '@/components/bilo/palette'
import { Head } from '@/components/bilo/parts'
import { cn } from '@/lib/utils'

/**
 * The inside of the app mark: BILO's head on a Navy rounded square, on a 512 × 512 canvas. The
 * same artwork is exported to `public/favicon.svg` (a unit test keeps them equal), from which
 * `pnpm gen:pwa-assets` makes the app icons.
 */
export function BrandMarkArtwork({ prefix }: { prefix: string }) {
  return (
    <>
      {/* Low detail: no blur filters, so the mark stays crisp at 16–32 px and in static icons. */}
      <BiloDefs prefix={prefix} detail="low" />
      <rect width="512" height="512" rx="112" fill={BILO_COLORS.navy} />
      <BiloProvider value={{ prefix, detail: 'low' }}>
        <g transform="translate(-44 88) scale(2.5)">
          <Head expression="happy" neck={false} />
        </g>
      </BiloProvider>
    </>
  )
}

/**
 * The app mark (BRD-01): BILO's head on Navy. Decorative: always place the app or company name next
 * to it. Fixed brand colours, so it reads the same in both themes.
 */
export function BrandMark({ className }: { className?: string }) {
  const prefix = `mark${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  return (
    <svg
      viewBox="0 0 512 512"
      aria-hidden="true"
      focusable="false"
      className={cn('size-8 shrink-0', className)}
    >
      <BrandMarkArtwork prefix={prefix} />
    </svg>
  )
}
