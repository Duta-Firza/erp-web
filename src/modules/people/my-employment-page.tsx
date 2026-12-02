import { IdCardIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useGetMyEmployment } from '@/api/generated/endpoints/me/me'
import { isApiProblem } from '@/api/problem'
import { EmptyState } from '@/components/empty-state'
import { PageHeader } from '@/components/page-header'
import { QueryStates } from '@/components/query-states'
import { Skeleton } from '@/components/ui/skeleton'
import { EmploymentRecord } from './employee-detail-page'
import { EmployeePositions } from './employee-positions'
import { EmploymentStatusBadge } from './employment-status-badge'

/** My employment (PPL-01): the signed-in user's own record in the active company, read-only. */
export function MyEmploymentPage() {
  const { t } = useTranslation('people')
  const employment = useGetMyEmployment({ query: { retry: false } })
  const none = isApiProblem(employment.error) && employment.error.status === 404

  return (
    <>
      <PageHeader title={t('mine.title')} description={t('mine.description')} />
      {none ? (
        <EmptyState
          icon={IdCardIcon}
          title={t('mine.none')}
          description={t('mine.noneDescription')}
        />
      ) : (
        <QueryStates
          query={employment}
          loading={<Skeleton className="h-96 w-full max-w-3xl rounded-xl" />}
        >
          {employment.data && (
            <div className="grid max-w-3xl gap-6">
              <p className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium">{employment.data.person.fullName}</span>
                <EmploymentStatusBadge employee={employment.data} />
              </p>
              <EmploymentRecord employee={employment.data} />
              <EmployeePositions employee={employment.data} canManage={false} />
              <p className="text-sm text-muted-foreground">{t('mine.correction')}</p>
            </div>
          )}
        </QueryStates>
      )}
    </>
  )
}
