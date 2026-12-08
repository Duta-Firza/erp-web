import type { Breadcrumb, ErrorEvent, EventHint } from '@sentry/react'
import type { ClientConfig } from '@/api/generated/model'
import { clientProblemCodes, isApiProblem } from '@/api/problem'
import { type RouteIdResolver, scrubBreadcrumb, scrubEvent } from './monitoring-scrub'
import type { SentryClient, SentrySetup } from './monitoring-sentry'

/*
 * Error reporting (OPS-04, ADR 0015). Sentry stays off unless the API's public client config
 * (`GET /api/v1/client-config`) has a browser DSN: only then is the SDK loaded, with a dynamic
 * `import()`, so builds and environments without one ship and load no Sentry code. Errors raised
 * before it loads wait in a small buffer (at most 20) and are sent once it is ready.
 *
 * What is reported: uncaught errors and unhandled rejections, React root errors, route error pages
 * and service worker errors (through an open window). Never: API problems below 500, problems the
 * API produced itself (it reports its own 5xx), offline failures and aborted requests.
 */

/** The release of this build (`erp-web@<git SHA>`), baked in by vite.config.ts. */
export const APP_RELEASE = __APP_RELEASE__

/** The tags the web sets (a subset of the scrubber's allowlist). */
export type MonitoringTag = 'source' | 'requestId' | 'route' | 'companyId' | 'locale'

export interface ReportContext {
  level?: 'error' | 'warning'
  tags?: Partial<Record<MonitoringTag, string>>
}

const BUFFER_LIMIT = 20

type State = 'idle' | 'on' | 'off'
let state: State = 'idle'
let client: SentryClient | null = null
let buffer: { error: unknown; context: ReportContext }[] = []
const reported = new WeakSet<object>()
let lastEventId: string | undefined
let userId: string | null = null
let routeIdOf: RouteIdResolver = () => undefined

function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError'
  )
}

/** A chunk missing after a deploy (the page still runs the old version). */
function isChunkLoadError(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(
    error.message,
  )
}

/**
 * Whether an error is reported, and at which level (`null`: not at all):
 * - API problems only from 500 up, and only when the API did not produce them itself (a proxy's
 *   error page, `UNEXPECTED_RESPONSE`): the API reports its own 5xx with the request ID;
 * - network failures (offline, CORS) and aborted requests never;
 * - a failed dynamic import as a warning.
 */
export function classifyError(
  error: unknown,
  online: boolean = typeof navigator === 'undefined' || navigator.onLine,
): 'error' | 'warning' | null {
  if (isApiProblem(error)) {
    if (error.status < 500) return null
    return error.code === clientProblemCodes.unexpectedResponse ? 'error' : null
  }
  if (isAbortError(error)) return null
  if (isChunkLoadError(error)) return 'warning'
  if (!online) return null
  return 'error'
}

function send(error: unknown, context: ReportContext, level: 'error' | 'warning'): void {
  if (!client) return
  const tags: Record<string, string> = {}
  for (const [key, value] of Object.entries(context.tags ?? {})) {
    if (typeof value === 'string') tags[key] = value
  }
  lastEventId = client.capture(error, { level, tags })
}

/**
 * Reports an error (`src/lib/monitoring.ts`). Nothing happens without a DSN; before the SDK loads
 * the error waits in the buffer. The same error object is reported once, even when a route error
 * page and React's root handler both see it.
 */
export function reportError(error: unknown, context: ReportContext = {}): void {
  if (state === 'off') return
  const classified = classifyError(error)
  if (classified === null) return
  if (typeof error === 'object' && error !== null) {
    if (reported.has(error)) return
    reported.add(error)
  }
  const level = context.level ?? classified
  if (state === 'on') {
    send(error, context, level)
    return
  }
  if (buffer.length < BUFFER_LIMIT) buffer.push({ error, context: { ...context, level } })
}

/** The last browser event ID, sent with a bug report (OPS-06). */
export function lastErrorEventId(): string | undefined {
  return lastEventId
}

/** The signed-in user, as `{ id }` only. */
export function setMonitoringUser(id: string | null): void {
  userId = id
  client?.setUserId(id)
}

/** How a path becomes a route ID (`/_app/$company/attendance/`), set by the app's router. */
export function setRouteIdResolver(resolver: RouteIdResolver): void {
  routeIdOf = resolver
}

type LoadSdk = () => Promise<{ startSentry: (setup: SentrySetup) => SentryClient }>

interface StartOptions {
  loadConfig: () => Promise<ClientConfig>
  loadSdk?: LoadSdk
  release?: string
}

/**
 * Asks the API whether error tracking is on, after the first render (main.tsx). Without a DSN the
 * buffer is dropped and nothing more happens; with one the SDK loads and the buffer is sent. When
 * the config cannot be read (offline), it asks again once the device is back online.
 */
export async function startMonitoring({
  loadConfig,
  loadSdk = () => import('./monitoring-sentry'),
  release = APP_RELEASE,
}: StartOptions): Promise<void> {
  if (state !== 'idle') return
  let config: ClientConfig
  try {
    config = await loadConfig()
  } catch {
    window.addEventListener(
      'online',
      () => void startMonitoring({ loadConfig, loadSdk, release }),
      { once: true },
    )
    return
  }
  if (config.sentry === null) {
    state = 'off'
    buffer = []
    return
  }
  const { startSentry } = await loadSdk()
  client = startSentry({
    dsn: config.sentry.dsn,
    environment: config.environment,
    release,
    beforeSend: (event: ErrorEvent, hint: EventHint) =>
      classifyError(hint.originalException) === null ? null : scrubEvent(event, routeIdOf),
    beforeBreadcrumb: (breadcrumb: Breadcrumb) => scrubBreadcrumb(breadcrumb, routeIdOf),
  })
  client.setUserId(userId)
  state = 'on'
  const waiting = buffer
  buffer = []
  for (const { error, context } of waiting) send(error, context, context.level ?? 'error')
}

/**
 * Catches uncaught errors and unhandled rejections until the SDK takes over (its own global
 * handlers), so an error during start-up is not lost. Installed once, from main.tsx.
 */
export function catchEarlyErrors(target: Window = window): void {
  target.addEventListener('error', (event) => {
    if (state === 'idle') reportError(event.error ?? event.message, { tags: { source: 'window' } })
  })
  target.addEventListener('unhandledrejection', (event) => {
    if (state === 'idle') reportError(event.reason, { tags: { source: 'window' } })
  })
}

/** An error the service worker posted to this window (`erp:sw-error`), as an `Error`. */
export function serviceWorkerError(message: string, stack: string | undefined): Error {
  const error = new Error(message)
  error.name = 'ServiceWorkerError'
  if (stack) error.stack = stack
  return error
}

/** Tests only: back to the start. */
export function resetMonitoringForTests(): void {
  state = 'idle'
  client = null
  buffer = []
  lastEventId = undefined
  userId = null
  routeIdOf = () => undefined
}
