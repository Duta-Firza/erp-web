/*
 * "The session has ended" signal. The query client raises it when an API call answers
 * `401 UNAUTHENTICATED` for a signed-in user (see src/app/query-client.ts), and
 * `SessionExpiryHandler` reacts by clearing the cache and sending the user to the login page.
 *
 * While the app itself ends the session (sign-out, or the expiry handling already running), the
 * stray 401s from queries that refetch in the meantime are expected, so they are ignored.
 */

type Listener = () => void

const listeners = new Set<Listener>()
let ending = false

export function onSessionExpired(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function notifySessionExpired(): void {
  if (ending) return
  for (const listener of listeners) listener()
}

/** Runs `task` while ignoring session-expired signals, for flows that end the session on purpose. */
export async function whileEndingSession<T>(task: () => Promise<T>): Promise<T> {
  ending = true
  try {
    return await task()
  } finally {
    ending = false
  }
}

/*
 * "Set up 2FA first" (OPS-05): an API call answered `403 MFA_SETUP_REQUIRED`, because the account
 * requires 2FA and this session has not passed it. The fetch wrapper raises it, and
 * `MfaSetupRedirect` opens the setup page with a redirect back.
 */

const mfaListeners = new Set<Listener>()

export function onMfaSetupRequired(listener: Listener): () => void {
  mfaListeners.add(listener)
  return () => {
    mfaListeners.delete(listener)
  }
}

export function notifyMfaSetupRequired(): void {
  if (ending) return
  for (const listener of mfaListeners) listener()
}
