import { createFileRoute, notFound } from '@tanstack/react-router'
import { ComponentShowcase } from '@/app/dev/component-showcase'
import { showcaseEnabled } from '@/app/dev/showcase'

export const Route = createFileRoute('/_app/dev/components')({
  beforeLoad: () => {
    if (!showcaseEnabled) throw notFound()
  },
  component: ComponentShowcase,
})
