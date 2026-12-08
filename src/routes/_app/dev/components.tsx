import { createFileRoute, notFound } from '@tanstack/react-router'
import { ComponentShowcase } from '@/app/dev/component-showcase'
import { showcaseEnabled } from '@/app/dev/showcase'
import { loadNamespace } from '@/i18n'

export const Route = createFileRoute('/_app/dev/components')({
  beforeLoad: () => {
    if (!showcaseEnabled) throw notFound()
  },
  // The `dev` strings load with the page (OPS-07).
  loader: () => loadNamespace('dev'),
  component: ComponentShowcase,
})
