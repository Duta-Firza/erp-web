import { WifiOffIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useOnlineStatus } from '@/lib/use-online-status'

/**
 * Tells the user when the device is offline. The live region stays in the DOM so screen readers
 * announce the change.
 */
export function OfflineBanner() {
  const { t } = useTranslation()
  const online = useOnlineStatus()

  return (
    <div role="status" aria-live="polite" className="print:hidden">
      {!online && (
        <p className="flex items-center gap-2 border-b bg-warning/12 px-page py-2.5 text-sm font-medium text-warning">
          <WifiOffIcon className="size-4 shrink-0" aria-hidden="true" />
          <span>{t('states.offline')}</span>
        </p>
      )}
    </div>
  )
}
