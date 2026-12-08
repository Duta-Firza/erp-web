import {
  type Breadcrumb,
  breadcrumbsIntegration,
  browserApiErrorsIntegration,
  captureException,
  dedupeIntegration,
  type ErrorEvent,
  type EventHint,
  globalHandlersIntegration,
  init,
  linkedErrorsIntegration,
  type SeverityLevel,
  setUser,
} from '@sentry/react'

/*
 * The Sentry browser SDK (OPS-04, ADR 0015). Only `src/lib/monitoring.ts` imports this module, with
 * a dynamic `import()`, and only when the API's client config has a DSN: builds and environments
 * without one never load it. Session replay, user feedback, profiling, tracing and screenshots are
 * not imported, so they are not in the bundle.
 */

export interface SentrySetup {
  dsn: string
  environment: string
  release: string
  beforeSend: (event: ErrorEvent, hint: EventHint) => ErrorEvent | null
  beforeBreadcrumb: (breadcrumb: Breadcrumb) => Breadcrumb | null
}

export interface SentryClient {
  capture: (
    error: unknown,
    context: { level: SeverityLevel; tags: Record<string, string> },
  ) => string
  setUserId: (id: string | null) => void
}

export function startSentry(setup: SentrySetup): SentryClient {
  init({
    dsn: setup.dsn,
    environment: setup.environment,
    release: setup.release,
    sampleRate: 1,
    // Only these: uncaught errors and rejections, error causes, duplicates dropped, timer and
    // event-handler errors, and breadcrumbs without the console or the DOM.
    defaultIntegrations: false,
    integrations: [
      globalHandlersIntegration(),
      linkedErrorsIntegration(),
      dedupeIntegration(),
      browserApiErrorsIntegration(),
      breadcrumbsIntegration({ dom: false, fetch: true, history: true, sentry: false, xhr: false }),
    ],
    // SDK 11's replacement for `sendDefaultPii: false`.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    beforeSend: setup.beforeSend,
    beforeBreadcrumb: setup.beforeBreadcrumb,
  })
  return {
    capture: (error, context) => captureException(error, context),
    setUserId: (id) => setUser(id === null ? null : { id }),
  }
}
