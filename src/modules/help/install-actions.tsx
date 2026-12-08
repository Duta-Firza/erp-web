import { CircleCheckIcon, DownloadIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useInstallPrompt } from '@/lib/install-prompt'
import { isStandalone } from '@/modules/platform/notifications/push-device'

/**
 * The top of "Pasang aplikasi" (OPS-06): "BILO sudah terpasang" when the app runs installed, and
 * "Pasang sekarang" where the browser offered its install prompt. Otherwise the steps below guide.
 */
export function InstallActions() {
  const { t } = useTranslation('help')
  const install = useInstallPrompt()
  const [installed] = useState(isStandalone)

  if (installed) {
    return (
      <p className="flex items-center gap-2 rounded-xl bg-success/12 p-3 text-sm font-medium text-success">
        <CircleCheckIcon className="size-4 shrink-0" aria-hidden="true" />
        {t('install.installed')}
      </p>
    )
  }
  if (!install.available) return null
  return (
    <div>
      <Button
        type="button"
        className="w-full sm:w-auto"
        onClick={async () => {
          if ((await install.prompt()) === 'accepted') toast.success(t('install.accepted'))
        }}
      >
        <DownloadIcon aria-hidden="true" />
        {t('install.installNow')}
      </Button>
    </div>
  )
}
