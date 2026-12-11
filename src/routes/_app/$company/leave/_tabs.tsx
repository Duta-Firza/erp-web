import { createFileRoute, Outlet, useMatchRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { useActiveCompany } from '@/app/navigation'
import { PageHeader } from '@/components/page-header'
import { SubNav, type SubNavItem } from '@/components/sub-nav'
import { mediaQueries } from '@/lib/media'
import { settleWithin } from '@/lib/settle-within'
import { useMediaQuery } from '@/lib/use-media-query'
import { pageHelp } from '@/modules/help/content/page-help'
import { useCan } from '@/modules/iam/permissions'
import { NewLeaveButton } from '@/modules/leave/my/my-leave-page'
import { prefetchMyTeam, useShowsLeaveTeam } from '@/modules/leave/team/use-shows-leave-team'

/**
 * "Cuti" (LEV-06): "Saya", with "Tim" (LEV-07) for managers and HR and "Kelola" (LEV-08) for HR.
 * The request form, the request
 * detail and the balance detail are full pages outside it. "Ajukan cuti" sits in the page header
 * on "Saya" from 1024 px.
 */
export const Route = createFileRoute('/_app/$company/leave/_tabs')({
  // Whether the "Saya | Tim" tabs show depends on the direct reports, so the page waits for them,
  // at most a second, rather than pushing the content down when they land (OPS-08).
  loader: ({ context }) => settleWithin(prefetchMyTeam(context.queryClient)),
  component: LeaveLayout,
})

function LeaveLayout() {
  const { t } = useTranslation('leave')
  const { company } = Route.useParams()
  const showsTeam = useShowsLeaveTeam()
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const matchRoute = useMatchRoute()
  const onMine = Boolean(matchRoute({ to: '/$company/leave', params: { company } }))
  const onManage = Boolean(matchRoute({ to: '/$company/leave/manage', params: { company } }))
  const active = useActiveCompany()
  const can = useCan()
  // "Kelola" (LEV-08): HR's balances, requests and ledger.
  const manages = Boolean(
    active && (can('leave.balance.read', active.id) || can('leave.record.read', active.id)),
  )
  const items: SubNavItem[] = [
    {
      id: 'mine',
      label: t('area.sections.mine'),
      to: '/$company/leave',
      params: { company },
      exact: true,
    },
    ...(showsTeam
      ? [
          {
            id: 'team',
            label: t('area.sections.team'),
            to: '/$company/leave/team' as const,
            params: { company },
          },
        ]
      : []),
    ...(manages
      ? [
          {
            id: 'manage',
            label: t('area.sections.manage'),
            to: '/$company/leave/manage' as const,
            params: { company },
          },
        ]
      : []),
  ]
  return (
    <>
      <PageHeader
        help={onMine ? pageHelp.leave : onManage ? pageHelp.manageLeave : pageHelp.teamLeave}
        title={t('area.title')}
        description={
          onMine
            ? t('area.description')
            : onManage
              ? t('manage.description')
              : t('team.description')
        }
        actions={onMine && isDesktop ? <NewLeaveButton /> : undefined}
      />
      <SubNav label={t('area.sections.label')} items={items} />
      <Outlet />
    </>
  )
}
