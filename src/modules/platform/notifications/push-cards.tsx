import {
  BellOffIcon,
  BellRingIcon,
  CircleCheckIcon,
  InfoIcon,
  SendIcon,
  ShareIcon,
  SmartphoneIcon,
} from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BiloIllustration } from '@/components/bilo/bilo-illustration'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { promptSnoozed, snoozePrompt } from './push-device'
import { type PushDeviceState, usePushDevice } from './use-push-device'

/** Steps to install the app on iOS or iPadOS, where push needs the Home Screen (16.4+). */
export function InstallGuideSheet({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation('platform')
  const { t: tc } = useTranslation()
  const steps = ['step1', 'step2', 'step3', 'step4'] as const
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('notifications.installGuide.title')}
      description={t('notifications.installGuide.description')}
      footer={
        <Button type="button" onClick={() => onOpenChange(false)}>
          {tc('actions.close')}
        </Button>
      }
    >
      <ol className="grid gap-3">
        {steps.map((step, index) => (
          <li key={step} className="flex items-start gap-3 text-sm">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted font-semibold tabular-nums">
              {index + 1}
            </span>
            <span className="pt-1 text-pretty">
              {t(`notifications.installGuide.${step}`)}
              {step === 'step1' && (
                <ShareIcon className="ml-1 inline size-4 align-text-bottom" aria-hidden="true" />
              )}
            </span>
          </li>
        ))}
      </ol>
    </ResponsiveDialog>
  )
}

const stateText = {
  'server-disabled': 'notifications.push.unavailable',
  'ios-not-installed': 'notifications.push.iosInstall',
  unsupported: 'notifications.push.unsupported',
  denied: 'notifications.push.denied',
  off: 'notifications.push.off',
  on: 'notifications.push.on',
} as const satisfies Record<Exclude<PushDeviceState, 'loading'>, string>

/**
 * "Notifikasi push di perangkat ini" (PLT-04, account settings): the state of push on this device
 * and what can be done about it, including the iOS install guide and a test push.
 */
export function PushDeviceCard({ device }: { device: ReturnType<typeof usePushDevice> }) {
  const { t } = useTranslation('platform')
  const titleId = useId()
  const [guideOpen, setGuideOpen] = useState(false)
  const { state, busy } = device
  const Icon =
    state === 'on'
      ? CircleCheckIcon
      : state === 'off'
        ? BellRingIcon
        : state === 'ios-not-installed'
          ? SmartphoneIcon
          : state === 'denied'
            ? BellOffIcon
            : InfoIcon

  return (
    <Card role="region" aria-labelledby={titleId}>
      <CardContent className="grid gap-4">
        <h2 id={titleId} className="text-base font-semibold">
          {t('notifications.push.title')}
        </h2>
        {state === 'loading' ? (
          <Skeleton className="h-10 w-full" aria-busy="true" />
        ) : (
          <p className="flex items-start gap-2 text-sm text-pretty">
            <Icon
              className={
                state === 'on'
                  ? 'mt-0.5 size-4 shrink-0 text-success'
                  : 'mt-0.5 size-4 shrink-0 text-muted-foreground'
              }
              aria-hidden="true"
            />
            <span>{t(stateText[state])}</span>
          </p>
        )}
        {state === 'off' && (
          <Button
            type="button"
            className="justify-self-start"
            disabled={busy}
            onClick={() => void device.enable()}
          >
            <BellRingIcon aria-hidden="true" />
            {t('notifications.push.enable')}
          </Button>
        )}
        {state === 'on' && (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => void device.test()}
            >
              <SendIcon aria-hidden="true" />
              {t('notifications.push.test')}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => void device.disable()}
            >
              <BellOffIcon aria-hidden="true" />
              {t('notifications.push.disable')}
            </Button>
          </div>
        )}
        {state === 'ios-not-installed' && (
          <>
            <Button
              type="button"
              variant="outline"
              className="justify-self-start"
              onClick={() => setGuideOpen(true)}
            >
              <ShareIcon aria-hidden="true" />
              {t('notifications.push.iosInstallAction')}
            </Button>
            <InstallGuideSheet open={guideOpen} onOpenChange={setGuideOpen} />
          </>
        )}
      </CardContent>
    </Card>
  )
}

/**
 * The prompt on Home and in the approvals inbox (PLT-04, APR-02): shown while push is supported,
 * the server is ready and the permission is undecided. "Nanti saja" hides it for 30 days on this
 * device.
 */
export function PushPromptCard({ className }: { className?: string }) {
  const { t } = useTranslation('platform')
  const device = usePushDevice({ prompt: true })
  const [snoozed, setSnoozed] = useState(promptSnoozed)
  const titleId = useId()
  if (snoozed || !device.canPrompt) return null
  return (
    <Card role="region" aria-labelledby={titleId} className={className}>
      <CardContent className="grid gap-3">
        <div className="flex items-start gap-3">
          {/* BILO holds the bell (BRD-01): the prompt is a reminder, not an alert. */}
          <BiloIllustration pose="notification" size="xs" />
          <div className="min-w-0 space-y-1">
            <h2 id={titleId} className="text-base font-semibold">
              {t('notifications.prompt.title')}
            </h2>
            <p className="text-sm text-pretty text-muted-foreground">
              {t('notifications.prompt.description')}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 sm:justify-end">
          <Button
            type="button"
            variant="ghost"
            className="flex-1 sm:flex-none"
            onClick={() => {
              snoozePrompt()
              setSnoozed(true)
            }}
          >
            {t('notifications.prompt.later')}
          </Button>
          <Button
            type="button"
            className="flex-1 sm:flex-none"
            disabled={device.busy}
            onClick={() => void device.enable()}
          >
            {t('notifications.prompt.enable')}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
