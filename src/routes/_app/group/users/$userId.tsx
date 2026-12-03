import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { PageHeader } from '@/components/page-header'
import { NoAccessState } from '@/components/query-states'
import { useCan } from '@/modules/iam/permissions'
import { GroupUserDetail } from '@/modules/iam/users/group-user-detail'

/** One user of the group (IAM-04): status, companies, sessions and the account actions. */
export const Route = createFileRoute('/_app/group/users/$userId')({
  component: GroupUserRoute,
})

function GroupUserRoute() {
  const { userId } = Route.useParams()
  const { t } = useTranslation('iam')
  const can = useCan()
  if (!can('iam.user.read')) {
    return (
      <>
        <PageHeader title={t('groupUsers.title')} />
        <NoAccessState />
      </>
    )
  }
  return <GroupUserDetail key={userId} userId={userId} variant="page" />
}
