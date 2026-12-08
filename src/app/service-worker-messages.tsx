import { useRouter } from '@tanstack/react-router'
import { useEffect } from 'react'
import { reportError, serviceWorkerError } from '@/lib/monitoring'
import { safeRedirect } from '@/lib/safe-redirect'
import { isServiceWorkerMessage } from '@/sw/push'

type PushListener = () => void

const pushListeners = new Set<PushListener>()

/**
 * Runs `listener` whenever the service worker reports a push (PLT-04), for example to refresh the
 * unread count. Returns the unsubscribe function.
 */
export function onPushReceived(listener: PushListener): () => void {
  pushListeners.add(listener)
  return () => {
    pushListeners.delete(listener)
  }
}

/**
 * Listens to the service worker (src/sw.ts): a clicked notification sends this window to its link
 * through the router, without reloading the page, and a push lets the app refresh its counts.
 */
export function ServiceWorkerMessages() {
  const router = useRouter()

  useEffect(() => {
    const container = typeof navigator === 'undefined' ? undefined : navigator.serviceWorker
    if (!container) return
    const onMessage = (event: MessageEvent) => {
      const data: unknown = event.data
      if (!isServiceWorkerMessage(data)) return
      if (data.type === 'erp:navigate') {
        void router.navigate({ href: safeRedirect(data.url) })
        return
      }
      if (data.type === 'erp:sw-error') {
        reportError(serviceWorkerError(data.message, data.stack), {
          tags: { source: 'service-worker' },
        })
        return
      }
      for (const listener of pushListeners) listener()
    }
    container.addEventListener('message', onMessage)
    return () => container.removeEventListener('message', onMessage)
  }, [router])

  return null
}
