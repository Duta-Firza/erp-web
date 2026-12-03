import { createFileRoute } from '@tanstack/react-router'
import {
  BriefcaseIcon,
  Building2Icon,
  BuildingIcon,
  ContactIcon,
  FolderTreeIcon,
  HistoryIcon,
  IdCardIcon,
  InfoIcon,
  KeyRoundIcon,
  LayoutGridIcon,
  MapPinIcon,
  NetworkIcon,
  SlidersHorizontalIcon,
  UsersIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { showcaseEnabled } from '@/app/dev/showcase'
import { isEmployed } from '@/app/navigation'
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
  const people = company && can(me, 'people.employee.read', company.id)
  const directory = company && can(me, 'people.directory.read', company.id)
  const companyProfile = company && can(me, 'org.company.read', company.id)
  const companySettings = company && can(me, 'org.company_settings.read', company.id)
  const workLocations = company && can(me, 'org.work_location.read', company.id)
  const departments = company && can(me, 'org.department.read', company.id)
  const positions = company && can(me, 'org.position.read', company.id)
  const companyAccess = company && can(me, 'iam.role_assignment.read', company.id)
  const companyAudit = company && can(me, 'platform.audit_log.read', company.id)
  const companyLinks =
    people ||
    companyProfile ||
    companySettings ||
    workLocations ||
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
          </List>
        </section>
      </div>
    </>
  )
}
