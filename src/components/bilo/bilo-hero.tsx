import { cn } from '@/lib/utils'
import { BiloIllustration } from './bilo-illustration'
import type { BiloPose } from './poses'

export interface BiloHeroContent {
  pose: BiloPose
  /** A short, friendly line, for example "Halo! Selamat datang kembali." */
  heading: string
  text: string
}

/**
 * BILO beside a form on the public pages from 1024px (BRD-01): BILO at `xl` on a soft cyan glow,
 * then a greeting. The page's h1 stays with the form, so the greeting is not a heading.
 */
export function BiloHero({
  pose,
  heading,
  text,
  className,
}: BiloHeroContent & { className?: string }) {
  return (
    <div className={cn('flex max-w-sm flex-col items-center gap-6 text-center', className)}>
      <div className="relative flex items-center justify-center">
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklch,var(--brand-cyan)_24%,transparent)_40%,transparent)]"
        />
        <BiloIllustration pose={pose} size="xl" className="relative" />
      </div>
      <div className="space-y-2">
        <p className="text-3xl font-semibold tracking-tight text-balance">{heading}</p>
        <p className="text-base text-pretty text-muted-foreground">{text}</p>
      </div>
    </div>
  )
}
