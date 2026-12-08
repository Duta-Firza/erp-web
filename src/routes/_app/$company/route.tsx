import { createFileRoute, notFound, Outlet, redirect } from '@tanstack/react-router'
import { ArchiveIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { getGetApprovalsSummaryQueryOptions } from '@/api/generated/endpoints/approvals/approvals'
import { isEmployed } from '@/app/navigation'
import { OfflineQueueSync } from '@/modules/attendance/offline/offline-queue'
import { can } from '@/modules/iam/permissions'
import { useMe } from '@/modules/iam/session'
import {
  activateCompany,
  deactivateCompany,
  findCompany,
  isCompanyCode,
} from '@/modules/org/active-company'
import { CompanyUnavailable } from '@/modules/org/company-unavailable'

/**
 * Company-scoped pages live under `/$company/...` (ORG-03). The code in the URL is
 * case-insensitive (normalised to lower case) and resolves to one of the user's companies from
 * `/me`; that company becomes active, so the API calls carry its ID as `X-Company-Id`.
 */
export const Route = createFileRoute('/_app/$company')({
  // Another company is another tenant: its pages start fresh (no state carried over).
  remountDeps: ({ params }) => params.company,
  beforeLoad: ({ context, params, location }) => {
    const { company: code } = params
    if (!isCompanyCode(code)) throw notFound()
    if (code !== code.toLowerCase()) {
      const rest = location.pathname.split('/').slice(2).join('/')
      throw redirect({
        href: `/${code.toLowerCase()}${rest ? `/${rest}` : ''}${location.searchStr}${location.hash ? `#${location.hash}` : ''}`,
        replace: true,
      })
    }
    const company = findCompany(context.me, code)
    if (company) {
      activateCompany(company, context.queryClient)
      // The approvals count (the tab badge and Home's greeting) starts with the page's chunks
      // rather than after the first render, so the greeting rarely grows under the user (OPS-07).
      if (company.canApprove) {
        void context.queryClient.prefetchQuery(getGetApprovalsSummaryQueryOptions())
      }
    } else deactivateCompany()
  },
  component: CompanyLayout,
})

function CompanyLayout() {
  const { t } = useTranslation('org')
  const { company: code } = Route.useParams()
  // From the live /me, so a removed membership takes effect within one refetch.
  const me = useMe()
  const company = findCompany(me, code)

  if (!company) {
    // Only super admins see every company, so only they can tell "does not exist" apart.
    const seesAll = can(me, 'org.company.access_any')
    return <CompanyUnavailable code={code} reason={seesAll ? 'not-found' : 'no-access'} />
  }
  return (
    <>
      {/* Clock events captured offline are sent while any page of the company is open (ATT-06). */}
      {me && isEmployed(me, company) && (
        <OfflineQueueSync userId={me.user.id} companyId={company.id} />
      )}
      {company.status === 'archived' && (
        <p className="mb-6 flex items-start gap-2 rounded-lg bg-warning/12 px-3 py-2.5 text-sm font-medium text-warning">
          <ArchiveIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t('archivedBanner')}
        </p>
      )}
      <Outlet />
    </>
  )
}
