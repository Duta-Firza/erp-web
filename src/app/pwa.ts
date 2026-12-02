import { registerSW } from 'virtual:pwa-register'

/**
 * Registers the service worker that precaches the app shell. The update strategy is "prompt" (see
 * vite.config.ts): a new version waits until every tab is closed, or until the user accepts the
 * "new version available" toast that FND-08 adds through `onNeedRefresh`.
 */
export function registerServiceWorker(): void {
  if (!('serviceWorker' in navigator)) return
  registerSW({
    immediate: true,
    onRegisterError(error: unknown) {
      console.error('Service worker registration failed', error)
    },
  })
}
