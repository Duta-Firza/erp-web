import { createFileRoute, Outlet } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { useActiveCompany } from '@/app/navigation'
import { PageHeader } from '@/components/page-header'
import { SubNav, type SubNavItem } from '@/components/sub-nav'
import { settleWithin } from '@/lib/settle-within'
import { prefetchRequestTypes } from '@/modules/approvals/inbox/inbox-queries'
import { pageHelp } from '@/modules/help/content/page-help'
import { useCan } from '@/modules/iam/permissions'

/** "Persetujuan" (APR-02): "Menunggu", "Riwayat" and, for HR, "Semua". */
export const Route = createFileRoute('/_app/$company/approvals/_inbox')({
  // The type filter's chips can wrap to a second row, so the page waits for the types, at most a
  // second, rather than pushing the list down when they land (OPS-08).
  loader: ({ context }) => settleWithin(prefetchRequestTypes(context.queryClient)),
  component: InboxLayout,
})

function InboxLayout() {
  const { t } = useTranslation('approvals')
  const { company } = Route.useParams()
  const active = useActiveCompany()
  const can = useCan()
  const readsAll = Boolean(active && can('approvals.request.read', active.id))
  const items: SubNavItem[] = [
    {
      id: 'pending',
      label: t('inbox.views.pending'),
      to: '/$company/approvals',
      params: { company },
      exact: true,
    },
    {
      id: 'decided',
      label: t('inbox.views.decided'),
      to: '/$company/approvals/history',
      params: { company },
    },
    ...(readsAll
      ? [
          {
            id: 'all',
            label: t('inbox.views.all'),
            to: '/$company/approvals/all' as const,
            params: { company },
          },
        ]
      : []),
  ]
  return (
    <>
      <PageHeader
        help={pageHelp.approvals}
        title={t('inbox.title')}
        description={t('inbox.description')}
      />
      <SubNav label={t('inbox.views.label')} items={items} />
      <Outlet />
    </>
  )
}
