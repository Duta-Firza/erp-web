import { useSyncExternalStore } from 'react'

/*
 * The browser's install prompt (`beforeinstallprompt`, Chromium only). It fires once, early, so it
 * is caught at start-up (main.tsx) and kept until Bantuan's "Pasang aplikasi" offers "Pasang
 * sekarang" (OPS-06). Safari has no such event: the guide shows the steps instead.
 */

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferred: BeforeInstallPromptEvent | null = null
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

function isInstallPromptEvent(event: Event): event is BeforeInstallPromptEvent {
  return 'prompt' in event && typeof event.prompt === 'function' && 'userChoice' in event
}

/** Starts listening. Called once from main.tsx, before the first render. */
export function listenForInstallPrompt(target: Window = window): void {
  target.addEventListener('beforeinstallprompt', (event) => {
    if (!isInstallPromptEvent(event)) return
    // Keeps the browser's own mini-infobar away: the guide offers the prompt instead.
    event.preventDefault()
    deferred = event
    emit()
  })
  target.addEventListener('appinstalled', () => {
    deferred = null
    emit()
  })
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Whether the browser offered to install the app, and a way to show its prompt (once). */
export function useInstallPrompt(): {
  available: boolean
  prompt: () => Promise<'accepted' | 'dismissed' | 'unavailable'>
} {
  const available = useSyncExternalStore(
    subscribe,
    () => deferred !== null,
    () => false,
  )
  return {
    available,
    prompt: async () => {
      const event = deferred
      if (!event) return 'unavailable'
      deferred = null
      emit()
      await event.prompt()
      return (await event.userChoice).outcome
    },
  }
}
