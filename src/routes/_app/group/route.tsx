import { createFileRoute, Link, Outlet } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { PageHeader } from '@/components/page-header'
import { NoAccessState } from '@/components/query-states'
import { Button } from '@/components/ui/button'
import { hasGroupArea } from '@/modules/iam/permissions'
import { useMe } from '@/modules/iam/session'
import { deactivateCompany } from '@/modules/org/active-company'

/**
 * The group area (`/group/...`): platform administration for group admins, with its own
 * navigation (see src/app/navigation.ts). Users without any group permission see the no-access
 * state; the API refuses their requests anyway.
 */
export const Route = createFileRoute('/_app/group')({
  // Group endpoints need no tenant context.
  beforeLoad: () => deactivateCompany(),
  component: GroupLayout,
})

function GroupLayout() {
  const { t } = useTranslation()
  const me = useMe()
  if (!hasGroupArea(me)) {
    return (
      <>
        <PageHeader title={t('nav.groups.group')} />
        <NoAccessState
          action={
            <Button asChild>
              <Link to="/">{t('actions.backToApp')}</Link>
            </Button>
          }
        />
      </>
    )
  }
  return <Outlet />
}
