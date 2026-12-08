import { useQueryClient } from '@tanstack/react-query'
import { Link, Navigate, useRouter } from '@tanstack/react-router'
import { ArrowLeftIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { getGetMeQueryKey, getGetMyMfaQueryKey, useGetMyMfa } from '@/api/generated/endpoints/me/me'
import { PageHeader } from '@/components/page-header'
import { QueryStates } from '@/components/query-states'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useMe } from '../session'
import { MfaSetupFlow } from './mfa-setup-flow'

/**
 * Turning 2FA on by choice (OPS-05, `/account/security/setup`): the same steps as the forced
 * setup, inside "Akun saya". When it is on already, the page goes back to "Keamanan".
 */
export function SecuritySetupPage() {
  const { t } = useTranslation('iam')
  const me = useMe()
  const mfa = useGetMyMfa()
  const router = useRouter()
  const queryClient = useQueryClient()

  const onFinished = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: getGetMyMfaQueryKey() }),
      queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() }),
    ])
    toast.success(t('mfa.setup.done'))
    await router.navigate({ to: '/account/security', replace: true })
  }

  return (
    <>
      <Button variant="ghost" className="-ml-3 mb-2 text-muted-foreground" asChild>
        <Link to="/account/security">
          <ArrowLeftIcon aria-hidden="true" />
          {t('mfa.security.title')}
        </Link>
      </Button>
      <PageHeader
        title={t('mfa.setup.voluntaryTitle')}
        description={t('mfa.setup.voluntaryDescription')}
      />
      <Card className="max-w-140">
        <CardContent>
          <QueryStates
            query={mfa}
            loading={
              <div className="grid gap-4" aria-busy="true">
                <Skeleton className="h-6 w-3/4" />
                <Skeleton className="h-32 w-full rounded-xl" />
              </div>
            }
          >
            {mfa.data?.enabled && <Navigate to="/account/security" replace />}
            {mfa.data && !mfa.data.enabled && (
              <MfaSetupFlow
                email={me?.user.email ?? ''}
                reauthRequired={mfa.data.reauthRequired}
                onFinished={onFinished}
              />
            )}
          </QueryStates>
        </CardContent>
      </Card>
    </>
  )
}
