import { createFileRoute, redirect } from '@tanstack/react-router'
import { hasGroupArea } from '@/modules/iam/permissions'
import { deactivateCompany, lastCompanyCode, resolveHome } from '@/modules/org/active-company'
import { HomeChooser } from '@/modules/org/home-chooser'

/**
 * `/` (ORG-03, PPL-02): the company last used on this device, the user's default company, the only
 * company, a picker for several, the group area for a super admin without companies, or the "no
 * company yet" state.
 */
export const Route = createFileRoute('/_app/')({
  beforeLoad: ({ context }) => {
    deactivateCompany()
    const target = resolveHome(context.me, lastCompanyCode(), hasGroupArea(context.me))
    if (target.kind === 'company') {
      throw redirect({ to: '/$company', params: { company: target.code }, replace: true })
    }
    if (target.kind === 'group') throw redirect({ to: '/group', replace: true })
  },
  component: HomeChooser,
})
