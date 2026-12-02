import { useTranslation } from 'react-i18next'
import { useGetCompany } from '@/api/generated/endpoints/company/company'
import { PageHeader } from '@/components/page-header'
import { QueryStates } from '@/components/query-states'
import { Skeleton } from '@/components/ui/skeleton'
import { CompanyProfile } from './company-detail-page'

/** My company (ORG-02): the active company's profile, read-only (`GET /api/v1/company`). */
export function MyCompanyPage() {
  const { t } = useTranslation('org')
  const company = useGetCompany()

  return (
    <>
      <PageHeader title={t('myCompany.title')} description={t('myCompany.description')} />
      <div className="max-w-3xl">
        <QueryStates query={company} loading={<Skeleton className="h-96 w-full rounded-xl" />}>
          {company.data && <CompanyProfile company={company.data} linkRelated={false} />}
        </QueryStates>
      </div>
    </>
  )
}
