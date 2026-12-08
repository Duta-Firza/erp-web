import type { FeedbackContext } from '@/api/generated/model'
import type { Language } from '@/i18n'

/** What the browser knows when the form is sent (OPS-06), passed in so the builder stays pure. */
export interface FeedbackEnvironment {
  /** `location.pathname`; a query string or fragment is dropped anyway. */
  pathname: string
  /** The active company, only when the user can open it (`useActiveCompany`). */
  companyId: string | undefined
  viewport: { width: number; height: number }
  standalone: boolean
  language: Language
  timezone: string | undefined
  online: boolean
  appVersion: string
  appRelease: string
  /** From an error state: the failed request and the last browser error event. */
  requestId?: string
  errorEventId?: string
}

function clamp(value: number): number {
  return Math.min(10_000, Math.max(1, Math.round(value) || 1))
}

function cut(value: string | undefined, max: number): string | undefined {
  if (!value) return undefined
  return value.slice(0, max)
}

/**
 * The context sent with a feedback item: the path only (never the query or the fragment, where
 * tokens and search terms live), the app version and release, the viewport, whether the app runs
 * installed, the language, the device timezone, whether the device was online, the active company
 * when the user can open it, and from an error state the request ID and the error event ID. The
 * browser, system and device come from the user agent on the server.
 */
export function buildFeedbackContext(environment: FeedbackEnvironment): FeedbackContext {
  const path = environment.pathname.replace(/[?#].*$/, '') || '/'
  const route = path.startsWith('/') ? path : `/${path}`
  const appRelease = cut(environment.appRelease, 40)
  const timezone = cut(environment.timezone, 64) ?? 'UTC'
  const requestId = cut(environment.requestId, 64)
  const errorEventId = cut(environment.errorEventId, 64)
  return {
    route: route.slice(0, 300),
    appVersion: environment.appVersion.slice(0, 40),
    ...(appRelease && { appRelease }),
    ...(environment.companyId && { companyId: environment.companyId }),
    viewport: {
      width: clamp(environment.viewport.width),
      height: clamp(environment.viewport.height),
    },
    displayMode: environment.standalone ? 'standalone' : 'browser',
    language: environment.language,
    timezone,
    online: environment.online,
    ...(requestId && { requestId }),
    ...(errorEventId && { errorEventId }),
  }
}

/** The form's limits, as the API checks them. */
export const MESSAGE_MIN = 10
export const MESSAGE_MAX = 2000

/** The message's problem, or `undefined` when it can be sent (trimmed, like the API). */
export function messageProblem(message: string): 'tooShort' | 'tooLong' | undefined {
  const length = message.trim().length
  if (length < MESSAGE_MIN) return 'tooShort'
  if (length > MESSAGE_MAX) return 'tooLong'
  return undefined
}
