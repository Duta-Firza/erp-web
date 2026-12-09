import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import type { CSSProperties } from 'react'
import { Toaster as Sonner, type ToasterProps } from 'sonner'
import { useTheme } from '@/app/theme'
import { mediaQueries } from '@/lib/media'
import { useMediaQuery } from '@/lib/use-media-query'

/**
 * shadcn/ui sonner, wired to the app theme (instead of next-themes) and to the responsive rule:
 * top centre below the app bar on mobile, bottom right from 768px.
 */
function Toaster(props: ToasterProps) {
  const { resolvedTheme } = useTheme()
  const isTabletUp = useMediaQuery(mediaQueries.md)
  const mobileOffset = { top: 'calc(var(--app-bar-height) + var(--safe-top) + 0.5rem)' }

  return (
    <Sonner
      theme={resolvedTheme}
      position={isTabletUp ? 'bottom-right' : 'top-center'}
      offset={isTabletUp ? 24 : mobileOffset}
      mobileOffset={mobileOffset}
      className="toaster group print:hidden"
      icons={{
        success: <CircleCheckIcon className="size-4 text-success" />,
        info: <InfoIcon className="size-4 text-info" />,
        warning: <TriangleAlertIcon className="size-4 text-warning" />,
        error: <OctagonXIcon className="size-4 text-destructive" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          '--normal-bg': 'var(--popover)',
          '--normal-text': 'var(--popover-foreground)',
          '--normal-border': 'var(--border)',
          '--border-radius': 'var(--radius-xl)',
        } as CSSProperties
      }
      {...props}
    />
  )
}

export { Toaster }
