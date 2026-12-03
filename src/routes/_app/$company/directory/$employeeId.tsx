import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { useActiveCompany } from '@/app/navigation'
import { PageHeader } from '@/components/page-header'
import { NoAccessState } from '@/components/query-states'
import { useCan } from '@/modules/iam/permissions'
import { DirectoryProfileView } from '@/modules/people/directory/directory-profile'

/** A colleague's profile (PPL-03). */
export const Route = createFileRoute('/_app/$company/directory/$employeeId')({
  component: ProfileRoute,
})

function ProfileRoute() {
  const { employeeId } = Route.useParams()
  const { t } = useTranslation('people')
  const company = useActiveCompany()
  const can = useCan()
  if (!company || !can('people.directory.read', company.id)) {
    return (
      <>
        <PageHeader title={t('directory.title')} />
        <NoAccessState />
      </>
    )
  }
  return (
    <DirectoryProfileView
      key={employeeId}
      employeeId={employeeId}
      code={company.code.toLowerCase()}
      variant="page"
    />
  )
}
