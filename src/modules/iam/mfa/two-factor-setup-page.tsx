import { LogOutIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useGetMyMfa } from '@/api/generated/endpoints/me/me'
import { QueryStates } from '@/components/query-states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { PublicPage } from '../public-page'
import { useMe } from '../session'
import { SignOutConfirm } from '../sign-out'
import { MfaSetupFlow } from './mfa-setup-flow'

interface TwoFactorSetupPageProps {
  /** 2FA is on: this session counts as verified, so the app opens. */
  onFinished: () => Promise<void> | void
}

/**
 * The forced 2FA setup (OPS-05, `/two-factor-setup`): an account that requires 2FA and has none
 * can do nothing else until it is set up (`403 MFA_SETUP_REQUIRED`). Shell-less, in the public
 * frame with a wider card and BILO `security`, and with "Keluar" as the way out.
 */
export function TwoFactorSetupPage({ onFinished }: TwoFactorSetupPageProps) {
  const { t } = useTranslation('iam')
  const me = useMe()
  const mfa = useGetMyMfa()
  const [signOutOpen, setSignOutOpen] = useState(false)

  return (
    <PublicPage
      wide
      title={t('mfa.setup.forcedTitle')}
      description={t('mfa.setup.forcedText')}
      hero={{
        pose: 'security',
        heading: t('mfa.setup.forcedHeroHeading'),
        text: t('mfa.setup.forcedHeroText'),
      }}
    >
      <QueryStates
        query={mfa}
        loading={
          <div className="grid gap-4" aria-busy="true">
            <Skeleton className="h-6 w-3/4" />
            <Skeleton className="h-32 w-full rounded-xl" />
          </div>
        }
      >
        {mfa.data && (
          <MfaSetupFlow
            email={me?.user.email ?? ''}
            reauthRequired={mfa.data.reauthRequired}
            onFinished={onFinished}
          />
        )}
      </QueryStates>
      <Button
        type="button"
        variant="ghost"
        className="mt-6 self-center text-muted-foreground"
        onClick={() => setSignOutOpen(true)}
      >
        <LogOutIcon aria-hidden="true" />
        {t('mfa.setup.signOut')}
      </Button>
      <SignOutConfirm open={signOutOpen} onOpenChange={setSignOutOpen} />
    </PublicPage>
  )
}
