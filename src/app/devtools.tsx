import { lazy, Suspense, useEffect, useState } from 'react'
import { readStorage, storageKeys, writeStorage } from '@/lib/storage'

const enabled = import.meta.env.DEV && import.meta.env.MODE !== 'test'

// Loaded only in development. Production builds drop these imports entirely.
const ReactQueryDevtools = enabled
  ? lazy(() =>
      import('@tanstack/react-query-devtools').then((m) => ({ default: m.ReactQueryDevtools })),
    )
  : null

const TanStackRouterDevtools = enabled
  ? lazy(() =>
      import('@tanstack/react-router-devtools').then((m) => ({
        default: m.TanStackRouterDevtools,
      })),
    )
  : null

/** ⌥⇧D on a Mac, Alt+Shift+D elsewhere. `code` ignores the character that Option types. */
export function isDevtoolsShortcut(event: KeyboardEvent): boolean {
  return event.altKey && event.shiftKey && !event.metaKey && !event.ctrlKey && event.code === 'KeyD'
}

/**
 * Whether the devtools buttons are hidden. The shortcut hides or shows them, for example when they
 * cover a button, and the choice is remembered on this device.
 */
export function useDevtoolsHidden(): boolean {
  const [hidden, setHidden] = useState(() => readStorage(storageKeys.devtoolsHidden) === 'true')

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isDevtoolsShortcut(event)) return
      event.preventDefault()
      setHidden((current) => {
        writeStorage(storageKeys.devtoolsHidden, String(!current))
        return !current
      })
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return hidden
}

export function Devtools() {
  if (!ReactQueryDevtools || !TanStackRouterDevtools) return null
  return <DevtoolsButtons />
}

function DevtoolsButtons() {
  const hidden = useDevtoolsHidden()
  if (!ReactQueryDevtools || !TanStackRouterDevtools || hidden) return null
  return (
    // Never printed.
    <div className="print:hidden">
      <Suspense fallback={null}>
        <ReactQueryDevtools buttonPosition="bottom-left" />
        <TanStackRouterDevtools position="bottom-right" />
      </Suspense>
    </div>
  )
}
