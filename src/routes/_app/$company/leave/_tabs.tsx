import { createFileRoute, Outlet, useMatchRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { PageHeader } from '@/components/page-header'
import { SubNav, type SubNavItem } from '@/components/sub-nav'
import { mediaQueries } from '@/lib/media'
import { useMediaQuery } from '@/lib/use-media-query'
import { NewLeaveButton } from '@/modules/leave/my/my-leave-page'
import { useShowsLeaveTeam } from '@/modules/leave/team/team-calendar-page'

/**
 * "Cuti" (LEV-06): "Saya", with "Tim" (LEV-07) for managers and HR. The request form, the request
 * detail and the balance detail are full pages outside it. "Ajukan cuti" sits in the page header
 * on "Saya" from 1024 px.
 */
export const Route = createFileRoute('/_app/$company/leave/_tabs')({
  component: LeaveLayout,
})

function LeaveLayout() {
  const { t } = useTranslation('leave')
  const { company } = Route.useParams()
  const showsTeam = useShowsLeaveTeam()
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const onMine = Boolean(useMatchRoute()({ to: '/$company/leave', params: { company } }))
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
  ]
  return (
    <>
      <PageHeader
        title={t('area.title')}
        description={onMine ? t('area.description') : t('team.description')}
        actions={onMine && isDesktop ? <NewLeaveButton /> : undefined}
      />
      <SubNav label={t('area.sections.label')} items={items} />
      <Outlet />
    </>
  )
}
