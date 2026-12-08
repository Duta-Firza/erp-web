import { createFileRoute } from '@tanstack/react-router'
import {
  BriefcaseIcon,
  Building2Icon,
  BuildingIcon,
  CalendarClockIcon,
  CalendarDaysIcon,
  ContactIcon,
  FolderTreeIcon,
  GitBranchIcon,
  HistoryIcon,
  IdCardIcon,
  InfoIcon,
  KeyRoundIcon,
  LayoutGridIcon,
  MapPinCheckIcon,
  MapPinIcon,
  NetworkIcon,
  PaletteIcon,
  SlidersHorizontalIcon,
  SlidersVerticalIcon,
  TreePalmIcon,
  UsersIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { PermissionCode } from '@/api/generated/model'
import { showcaseEnabled } from '@/app/dev/showcase'
import { adminEntryVisible, isEmployed, showsLocationsAsInformation } from '@/app/navigation'
import { List, ListItem } from '@/components/list'
import { PageHeader } from '@/components/page-header'
import { AccountSection } from '@/modules/iam/account-section'
import { can, hasGroupArea } from '@/modules/iam/permissions'
import { useMe } from '@/modules/iam/session'
import { ServerStatusItem } from '@/modules/platform/server-status-item'

export const Route = createFileRoute('/_app/$company/more/')({
  component: MorePage,
})

/**
 * The account (its pages, sign-out), the admin areas on mobile and app information. The theme and
 * language are set in "Akun saya" (PPL-05).
 */
function MorePage() {
  const { t } = useTranslation()
  const me = useMe()
  const { company: code } = Route.useParams()
  const company = me?.companies.find((candidate) => candidate.code.toLowerCase() === code)
  // Administration entries: the read permission, and an admin role or the manage permission
  // (see adminEntryVisible). Their pages still open by URL, read-only, for anyone who may read.
  const admin = (read: PermissionCode, manage: PermissionCode | null) =>
    Boolean(me && company && can(me, read, company.id) && adminEntryVisible(me, company, manage))
  const people = admin('people.employee.read', 'people.employee.manage')
  const directory = company && can(me, 'people.directory.read', company.id)
  const companyProfile = admin('org.company.read', 'org.company.update')
  const companySettings = admin('org.company_settings.read', 'org.company_settings.update')
  const workLocations = admin('org.work_location.read', 'org.work_location.manage')
  const locationsInformation = Boolean(me && company && showsLocationsAsInformation(me, company))
  const holidays = admin('attendance.holiday.read', 'attendance.holiday.manage')
  const schedules = admin('attendance.schedule.read', 'attendance.schedule.manage')
  const attendancePolicy = admin('attendance.policy.read', 'attendance.policy.update')
  const approvalFlows = admin('approvals.flow.read', 'approvals.flow.manage')
  const leaveSettings = admin('leave.type.read', 'leave.type.manage')
  // "Cuti" (LEV-06): phones reach it here, from Home and from "Pengajuan".
  const readsLeave = Boolean(
    me &&
      company &&
      (isEmployed(me, company) ||
        can(me, 'leave.balance.read', company.id) ||
        can(me, 'leave.record.read', company.id)),
  )
  const departments = admin('org.department.read', 'org.department.manage')
  const positions = admin('org.position.read', 'org.position.manage')
  const companyAccess = admin('iam.role_assignment.read', 'iam.role_assignment.manage')
  const companyAudit = admin('platform.audit_log.read', null)
  const companyLinks =
    people ||
    companyProfile ||
    companySettings ||
    workLocations ||
    holidays ||
    schedules ||
    attendancePolicy ||
    approvalFlows ||
    leaveSettings ||
    departments ||
    positions ||
    companyAccess ||
    companyAudit

  return (
    <>
      <PageHeader title={t('pages.more.title')} description={t('pages.more.description')} />
      <div className="grid max-w-2xl gap-8">
        <AccountSection />
        {company && (
          <List>
            {directory && (
              <ListItem
                leading={<ContactIcon />}
                title={t('nav.items.directory')}
                description={t('pages.more.directoryDescription')}
                to="/$company/directory"
                params={{ company: code }}
              />
            )}
            {directory && me && isEmployed(me, company) && (
              <ListItem
                leading={<NetworkIcon />}
                title={t('nav.items.team')}
                description={t('pages.more.teamDescription')}
                to="/$company/team"
                params={{ company: code }}
              />
            )}
            {locationsInformation && (
              <ListItem
                leading={<MapPinIcon />}
                title={t('nav.items.workLocations')}
                description={t('pages.more.workLocationsDescription')}
                to="/$company/settings/locations"
                params={{ company: code }}
              />
            )}
            {readsLeave && (
              <ListItem
                leading={<TreePalmIcon />}
                title={t('nav.items.leave')}
                description={t('pages.more.leaveDescription')}
                to="/$company/leave"
                params={{ company: code }}
              />
            )}
            <ListItem
              leading={<IdCardIcon />}
              title={t('pages.more.myEmployment')}
              description={t('pages.more.myEmploymentDescription')}
              to="/$company/more/employment"
              params={{ company: code }}
            />
          </List>
        )}
        {(companyLinks || hasGroupArea(me)) && (
          <section aria-labelledby="more-admin" className="grid gap-3">
            <h2 id="more-admin" className="text-base font-semibold">
              {t('pages.more.admin')}
            </h2>
            <List>
              {people && (
                <ListItem
                  leading={<UsersIcon />}
                  title={t('nav.items.people')}
                  description={t('pages.more.peopleDescription')}
                  to="/$company/people"
                  params={{ company: code }}
                />
              )}
              {companyProfile && (
                <ListItem
                  leading={<BuildingIcon />}
                  title={t('nav.items.companyProfile')}
                  description={t('pages.more.companyProfileDescription')}
                  to="/$company/settings/company"
                  params={{ company: code }}
                />
              )}
              {companySettings && (
                <ListItem
                  leading={<SlidersHorizontalIcon />}
                  title={t('nav.items.companySettings')}
                  description={t('pages.more.companySettingsDescription')}
                  to="/$company/settings/general"
                  params={{ company: code }}
                />
              )}
              {workLocations && (
                <ListItem
                  leading={<MapPinIcon />}
                  title={t('nav.items.workLocations')}
                  description={t('pages.more.workLocationsDescription')}
                  to="/$company/settings/locations"
                  params={{ company: code }}
                />
              )}
              {holidays && (
                <ListItem
                  leading={<CalendarDaysIcon />}
                  title={t('nav.items.holidays')}
                  description={t('pages.more.holidaysDescription')}
                  to="/$company/settings/holidays"
                  params={{ company: code }}
                />
              )}
              {schedules && (
                <ListItem
                  leading={<CalendarClockIcon />}
                  title={t('nav.items.schedules')}
                  description={t('pages.more.schedulesDescription')}
                  to="/$company/settings/schedules"
                  params={{ company: code }}
                />
              )}
              {attendancePolicy && (
                <ListItem
                  leading={<MapPinCheckIcon />}
                  title={t('nav.items.attendancePolicy')}
                  description={t('pages.more.attendancePolicyDescription')}
                  to="/$company/settings/attendance"
                  params={{ company: code }}
                />
              )}
              {approvalFlows && (
                <ListItem
                  leading={<GitBranchIcon />}
                  title={t('nav.items.approvalFlows')}
                  description={t('pages.more.approvalFlowsDescription')}
                  to="/$company/settings/approvals"
                  params={{ company: code }}
                />
              )}
              {leaveSettings && (
                <ListItem
                  leading={<SlidersVerticalIcon />}
                  title={t('nav.items.leaveSettings')}
                  description={t('pages.more.leaveSettingsDescription')}
                  to="/$company/settings/leave"
                  params={{ company: code }}
                />
              )}
              {departments && (
                <ListItem
                  leading={<FolderTreeIcon />}
                  title={t('nav.items.departments')}
                  description={t('pages.more.departmentsDescription')}
                  to="/$company/settings/departments"
                  params={{ company: code }}
                />
              )}
              {positions && (
                <ListItem
                  leading={<BriefcaseIcon />}
                  title={t('nav.items.positions')}
                  description={t('pages.more.positionsDescription')}
                  to="/$company/settings/positions"
                  params={{ company: code }}
                />
              )}
              {companyAccess && (
                <ListItem
                  leading={<KeyRoundIcon />}
                  title={t('nav.items.companyAccess')}
                  description={t('pages.more.companyAccessDescription')}
                  to="/$company/settings/access"
                  params={{ company: code }}
                />
              )}
              {companyAudit && (
                <ListItem
                  leading={<HistoryIcon />}
                  title={t('nav.items.companyAudit')}
                  description={t('pages.more.companyAuditDescription')}
                  to="/$company/settings/audit"
                  params={{ company: code }}
                />
              )}
              {hasGroupArea(me) && (
                <ListItem
                  leading={<Building2Icon />}
                  title={t('nav.items.groupArea')}
                  description={t('pages.more.groupAreaDescription')}
                  to="/group"
                />
              )}
            </List>
          </section>
        )}
        <section aria-labelledby="more-about" className="grid gap-3">
          <h2 id="more-about" className="text-base font-semibold">
            {t('pages.more.about')}
          </h2>
          <List>
            <ListItem
              leading={<InfoIcon />}
              title={t('app.name')}
              description={t('pages.more.version', { version: __APP_VERSION__ })}
            />
            <ServerStatusItem />
            {showcaseEnabled && (
              <ListItem
                leading={<LayoutGridIcon />}
                title={t('pages.more.showcase')}
                description={t('pages.more.showcaseDescription')}
                to="/dev/components"
              />
            )}
            {showcaseEnabled && (
              <ListItem
                leading={<PaletteIcon />}
                title={t('pages.more.brand')}
                description={t('pages.more.brandDescription')}
                to="/dev/brand"
              />
            )}
          </List>
        </section>
      </div>
    </>
  )
}
