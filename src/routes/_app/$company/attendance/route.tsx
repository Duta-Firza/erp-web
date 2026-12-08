import { createFileRoute, Outlet, useMatchRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { useActiveCompany } from '@/app/navigation'
import { PageHeader } from '@/components/page-header'
import { SubNav, type SubNavItem } from '@/components/sub-nav'
import { useShowsTeam } from '@/modules/attendance/team/team-attendance-page'
import { pageHelp } from '@/modules/help/content/page-help'
import { useCan } from '@/modules/iam/permissions'

/**
 * "Absensi": my attendance (ATT-08), with the team (ATT-09), reports and corrections (ATT-12) as
 * sub-tabs.
 */
export const Route = createFileRoute('/_app/$company/attendance')({
  component: AttendanceLayout,
})

function AttendanceLayout() {
  const { t } = useTranslation()
  const { t: ta } = useTranslation('attendance')
  const { company } = Route.useParams()
  const showsTeam = useShowsTeam()
  const active = useActiveCompany()
  const can = useCan()
  const readsReports = Boolean(active && can('attendance.report.read', active.id))
  const readsRecords = Boolean(active && can('attendance.record.read', active.id))
  const matchRoute = useMatchRoute()
  // The "?" follows the tab (OPS-06): mine, the team, or HR's reports and corrections.
  const help = matchRoute({ to: '/$company/attendance/team', params: { company }, fuzzy: true })
    ? pageHelp.teamAttendance
    : matchRoute({ to: '/$company/attendance/reports', params: { company }, fuzzy: true }) ||
        matchRoute({ to: '/$company/attendance/corrections', params: { company }, fuzzy: true })
      ? pageHelp.attendanceReports
      : pageHelp.myAttendance
  const items: SubNavItem[] = [
    {
      id: 'mine',
      label: ta('sections.mine'),
      to: '/$company/attendance',
      params: { company },
      exact: true,
    },
    ...(showsTeam
      ? [
          {
            id: 'team',
            label: ta('sections.team'),
            to: '/$company/attendance/team' as const,
            params: { company },
          },
        ]
      : []),
    ...(readsReports
      ? [
          {
            id: 'reports',
            label: ta('sections.reports'),
            to: '/$company/attendance/reports' as const,
            params: { company },
          },
        ]
      : []),
    // ATT-12: every correction of the company, for those who read every record.
    ...(readsRecords
      ? [
          {
            id: 'corrections',
            label: ta('sections.corrections'),
            to: '/$company/attendance/corrections' as const,
            params: { company },
          },
        ]
      : []),
  ]
  return (
    <>
      <PageHeader
        help={help}
        title={t('pages.attendance.title')}
        description={t(
          showsTeam ? 'pages.attendance.descriptionTeam' : 'pages.attendance.description',
        )}
      />
      <SubNav label={ta('sections.label')} items={items} />
      <Outlet />
    </>
  )
}
