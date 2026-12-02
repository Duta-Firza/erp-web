import { useRegisterSW } from 'virtual:pwa-register/react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

/**
 * Registers the service worker. The update strategy is "prompt" (see vite.config.ts): when a new
 * version is waiting, a toast offers to reload. Until the user accepts, the current version keeps
 * running, so a form in progress is never lost.
 */
export function PwaUpdatePrompt() {
  const { t } = useTranslation()
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    immediate: true,
    onRegisterError(error: unknown) {
      console.error('Service worker registration failed', error)
    },
  })

  useEffect(() => {
    if (!needRefresh) return
    const id = toast(t('pwa.updateAvailable'), {
      description: t('pwa.updateDescription'),
      duration: Number.POSITIVE_INFINITY,
      action: { label: t('actions.reload'), onClick: () => void updateServiceWorker(true) },
      onDismiss: () => setNeedRefresh(false),
    })
    return () => {
      toast.dismiss(id)
    }
  }, [needRefresh, setNeedRefresh, t, updateServiceWorker])

  return null
}
