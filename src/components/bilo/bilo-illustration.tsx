import { useId } from 'react'
import { cn } from '@/lib/utils'
import { BiloDefs, type BiloDetail, BiloProvider } from './defs'
import { type BiloPose, poseDefinitions } from './poses'

/** The illustration sizes (BRD-01): xs 40, sm 72, md 128, lg 200 and xl 280 px. */
export const biloSizes = ['xs', 'sm', 'md', 'lg', 'xl'] as const
export type BiloSize = (typeof biloSizes)[number]

/** Small drawings skip the blurred shadows and glows (BRD-01 technique budget). */
const detailBySize: Record<BiloSize, BiloDetail> = {
  xs: 'low',
  sm: 'low',
  md: 'high',
  lg: 'high',
  xl: 'high',
}

const sizeClasses: Record<BiloSize, string> = {
  xs: 'w-10',
  sm: 'w-18',
  md: 'w-32',
  lg: 'w-50',
  xl: 'w-70',
}

interface BiloIllustrationProps {
  pose: BiloPose
  size?: BiloSize
  className?: string
  /**
   * Makes the drawing meaningful (`role="img"` with this title). Leave it out when the text next
   * to BILO carries the meaning, which is almost always: the drawing is then hidden from assistive
   * technology.
   */
  title?: string
}

/**
 * BILO, the platform's mascot, in one of the registry poses (BRD-01, ADR 0014). Decorative by
 * default. The drawing keeps its proportions and never grows wider than its container.
 */
export function BiloIllustration({ pose, size = 'md', className, title }: BiloIllustrationProps) {
  // useId may contain characters that are awkward in url(#…) references.
  const prefix = `bilo${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const definition = poseDefinitions[pose]
  const labelled = title !== undefined && title !== ''

  const shared = {
    viewBox: definition.viewBox,
    xmlns: 'http://www.w3.org/2000/svg',
    'data-pose': pose,
    focusable: 'false' as const,
    className: cn('aspect-square h-auto max-w-full shrink-0', sizeClasses[size], className),
  }
  const detail = detailBySize[size]
  const drawing = (
    <>
      <BiloDefs prefix={prefix} detail={detail} />
      <BiloProvider value={{ prefix, detail }}>{definition.render()}</BiloProvider>
    </>
  )

  if (labelled) {
    return (
      <svg {...shared} role="img" aria-labelledby={`${prefix}-title`}>
        <title id={`${prefix}-title`}>{title}</title>
        {drawing}
      </svg>
    )
  }
  return (
    <svg {...shared} aria-hidden="true">
      {drawing}
    </svg>
  )
}
