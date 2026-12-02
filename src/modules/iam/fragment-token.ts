import { useRouterState } from '@tanstack/react-router'
import { useLayoutEffect, useState } from 'react'

/** The `token` of a URL fragment such as `#token=abc` (with or without the `#`), or `null`. */
export function tokenFromFragment(hash: string): string | null {
  const token = new URLSearchParams(hash.replace(/^#/, '')).get('token')?.trim()
  return token ? token : null
}

/**
 * The one-time token of an email link (`/reset-password#token=…`, `/activate#token=…`; IAM-02,
 * IAM-03). Browsers never send the fragment to a server, so the token stays out of logs and
 * `Referer` headers. It is read once, kept in memory only, and removed from the address bar and
 * the history entry (`history.replaceState`) before the page paints. Reloading the page therefore
 * loses it: the page asks the user to open the email link again.
 */
export function useFragmentToken(): string | null {
  const hash = useRouterState({ select: (state) => state.location.hash })
  const [token] = useState(() => tokenFromFragment(hash))

  useLayoutEffect(() => {
    if (window.location.hash === '') return
    const { pathname, search } = window.location
    // Keep the router's history state (its entry key), so back and forward still work.
    window.history.replaceState(window.history.state, '', `${pathname}${search}`)
  }, [])

  return token
}
