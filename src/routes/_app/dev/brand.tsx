import { createFileRoute, notFound } from '@tanstack/react-router'
import { showcaseEnabled } from '@/app/dev/showcase'
import { loadNamespace } from '@/i18n'
import { BrandPage } from '@/modules/brand/brand-page'

/**
 * The brand guideline page (BRD-01), for development for now: behind the same flag as the
 * component showcase. The page needs no session, so a public `/brand` later is only a route move.
 */
export const Route = createFileRoute('/_app/dev/brand')({
  beforeLoad: () => {
    if (!showcaseEnabled) throw notFound()
  },
  // The `brand` strings load with the page (OPS-07).
  loader: () => loadNamespace('brand'),
  component: BrandPage,
})
