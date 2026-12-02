import { Building2Icon, LogOutIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { EmptyState } from '@/components/empty-state'
import { List, ListItem } from '@/components/list'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { useMe } from '@/modules/iam/session'
import { SignOutConfirm } from '@/modules/iam/sign-out'
import { BrandDot, useRoleLabels } from './company-switcher'

/** `/` when no company is chosen yet: the company picker, or the "no company yet" state. */
export function HomeChooser() {
  const { t } = useTranslation('org')
  const { t: ti } = useTranslation('iam')
  const me = useMe()
  const roleLabels = useRoleLabels()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const companies = me?.companies ?? []

  if (companies.length === 0) {
    return (
      <>
        <PageHeader title={t('noCompany.title')} />
        <EmptyState
          icon={Building2Icon}
          title={t('noCompany.title')}
          description={t('noCompany.description')}
          action={
            <Button type="button" variant="outline" onClick={() => setConfirmOpen(true)}>
              <LogOutIcon aria-hidden="true" />
              {ti('logout.action')}
            </Button>
          }
        />
        <SignOutConfirm open={confirmOpen} onOpenChange={setConfirmOpen} />
      </>
    )
  }

  return (
    <div className="mx-auto w-full max-w-xl">
      <PageHeader title={t('picker.title')} description={t('picker.description')} />
      <List aria-label={t('switcher.list')}>
        {companies.map((company) => {
          const roles = roleLabels(company)
          return (
            <ListItem
              key={company.id}
              leading={<BrandDot color={company.brandColor} className="size-3.5" />}
              title={company.displayName}
              description={roles ? `${company.code} · ${roles}` : company.code}
              to="/$company"
              params={{ company: company.code.toLowerCase() }}
            />
          )
        })}
      </List>
    </div>
  )
}
