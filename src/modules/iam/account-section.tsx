import { CircleHelpIcon, LogOutIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Avatar } from '@/components/avatar'
import { List, ListItem } from '@/components/list'
import { Button } from '@/components/ui/button'
import { refetchOnImageError } from '@/lib/presigned-image'
import { accountSections } from '@/modules/people/account/account-sections'
import { useMeQuery } from './session'
import { SignOutConfirm } from './sign-out'

/**
 * The More page's account section: who is signed in, the account pages ("Akun saya" and its
 * sections, PPL-05) and "Sign out" with a confirmation.
 */
export function AccountSection() {
  const { t } = useTranslation('iam')
  const { t: tc } = useTranslation()
  const meQuery = useMeQuery()
  const me = meQuery.data
  const [confirmOpen, setConfirmOpen] = useState(false)
  if (!me) return null
  const { fullName, email, avatarUrl } = me.user

  return (
    <section aria-labelledby="more-account" className="grid gap-3">
      <h2 id="more-account" className="text-base font-semibold">
        {t('account.title')}
      </h2>
      <div className="flex min-w-0 items-center gap-3">
        <Avatar
          name={fullName}
          src={avatarUrl}
          size="lg"
          decorative
          onImageError={refetchOnImageError(meQuery)}
        />
        <div className="min-w-0">
          <p className="truncate font-medium">{fullName}</p>
          <p className="truncate text-sm text-muted-foreground">{email}</p>
        </div>
      </div>
      <List>
        {accountSections.map((section) => (
          <ListItem
            key={section.id}
            leading={<section.icon />}
            title={
              section.id === 'profile'
                ? tc('accountArea.title')
                : tc(`accountArea.items.${section.id}`)
            }
            description={tc(`accountArea.descriptions.${section.id}`)}
            to={section.to}
          />
        ))}
        <ListItem
          leading={<CircleHelpIcon />}
          title={tc('nav.items.help')}
          description={tc('help.description')}
          to="/help"
        />
      </List>
      <Button
        type="button"
        variant="outline"
        className="w-full md:w-fit"
        onClick={() => setConfirmOpen(true)}
      >
        <LogOutIcon aria-hidden="true" />
        {t('logout.action')}
      </Button>
      <SignOutConfirm open={confirmOpen} onOpenChange={setConfirmOpen} />
    </section>
  )
}
