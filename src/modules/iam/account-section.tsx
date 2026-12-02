import { LogOutIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Avatar } from '@/components/avatar'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useMe } from './session'
import { SignOutConfirm } from './sign-out'

/** The More page's account card: who is signed in, and "Sign out" with a confirmation. */
export function AccountSection() {
  const { t } = useTranslation('iam')
  const me = useMe()
  const [confirmOpen, setConfirmOpen] = useState(false)
  if (!me) return null
  const { fullName, email, avatarUrl } = me.user

  return (
    <section aria-labelledby="more-account" className="grid gap-3">
      <h2 id="more-account" className="text-base font-semibold">
        {t('account.title')}
      </h2>
      <Card>
        <CardContent className="grid gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <Avatar name={fullName} src={avatarUrl} size="lg" decorative />
            <div className="min-w-0">
              <p className="truncate font-medium">{fullName}</p>
              <p className="truncate text-sm text-muted-foreground">{email}</p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            className="w-full md:w-fit"
            onClick={() => setConfirmOpen(true)}
          >
            <LogOutIcon aria-hidden="true" />
            {t('logout.action')}
          </Button>
        </CardContent>
      </Card>
      <SignOutConfirm open={confirmOpen} onOpenChange={setConfirmOpen} />
    </section>
  )
}
