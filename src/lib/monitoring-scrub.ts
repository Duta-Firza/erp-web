import type { Breadcrumb, Event, Exception, StackFrame } from '@sentry/react'

/*
 * The browser's half of the scrubber (OPS-04, ADR 0015), matching erp-api's
 * `src/monitoring/scrub-text.ts` and `scrub-event.ts`: the same patterns, the same tag allowlist.
 * Names cannot be found by a pattern, so code never puts names or user text into errors, tags or
 * extra in the first place; this is the second layer. Types only from Sentry: this module is part
 * of the initial bundle, and the SDK is not.
 */

const BEARER = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g
/** Two decimals with four or more digits after the point: `-6.20001, 106.81667`. */
const COORDINATE_PAIR = /-?\d{1,3}\.\d{4,}\s*[,;/ ]\s*-?\d{1,3}\.\d{4,}/g
/** Indonesian numbers: `+62 812-3456-7890`, `6281234567890`, `081234567890`. */
const PHONE = /(?<![\w+])(?:\+62[\s-]?|62|0)8\d(?:[\s-]?\d){6,11}(?!\d)/g
/** 32 or more base64url characters: session tokens, reset tokens, keys, signatures. */
const LONG_TOKEN = /[A-Za-z0-9_-]{32,}/g
/** A UUID is an opaque ID (user, company, request), not a secret: it is kept. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The only tags an event may carry, as in erp-api. */
export const ALLOWED_TAGS: ReadonlySet<string> = new Set([
  'service',
  'requestId',
  'route',
  'companyId',
  'queue',
  'job',
  'attempts',
  'source',
  'locale',
])

/** Contexts that describe the runtime, never the person. Any other context is dropped. */
const ALLOWED_CONTEXTS: ReadonlySet<string> = new Set([
  'app',
  'browser',
  'culture',
  'device',
  'os',
  'react',
  'runtime',
  'trace',
])

/** Breadcrumb categories that are never sent: console lines and DOM clicks quote anything. */
const DROPPED_CATEGORIES: ReadonlySet<string> = new Set(['console', 'ui.click', 'ui.input'])

/**
 * Masks email addresses (`[email]`), Indonesian phone numbers (`[phone]`), coordinate pairs
 * (`[coords]`), `Bearer` values (`Bearer [token]`) and long tokens (`[token]`). UUIDs stay.
 */
export function maskText(value: string): string {
  return value
    .replace(BEARER, 'Bearer [token]')
    .replace(EMAIL, '[email]')
    .replace(COORDINATE_PAIR, '[coords]')
    .replace(PHONE, '[phone]')
    .replace(LONG_TOKEN, (match) => (UUID.test(match) ? match : '[token]'))
}

/** A URL without its query string and fragment, where reset tokens and search terms live. */
export function stripUrl(url: string): string {
  const end = url.search(/[?#]/)
  return end === -1 ? url : url.slice(0, end)
}

/** The path of a URL (absolute or relative), without the query string and the fragment. */
export function pathOfUrl(url: string): string {
  const stripped = stripUrl(url)
  const match = /^[a-z][a-z0-9+.-]*:\/\/[^/]*(\/.*)?$/i.exec(stripped)
  if (match !== null) return match[1] ?? '/'
  return stripped === '' ? '/' : stripped
}

/** Masks every string in a JSON-like value, recursively (`extra`, breadcrumb data). */
export function maskDeep(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') return maskText(value)
  if (depth > 8 || value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map((item) => maskDeep(item, depth + 1))
  const result: Record<string, unknown> = {}
  for (const [key, item] of Object.entries(value)) result[key] = maskDeep(item, depth + 1)
  return result
}

/** Where the app was: a route ID such as `/_app/$company/attendance/`, never the URL. */
export type RouteIdResolver = (path: string) => string | undefined

/**
 * `beforeBreadcrumb`: console and DOM breadcrumbs are dropped. Navigation keeps the route IDs;
 * fetch keeps the method, the path and the status. Messages are masked.
 */
export function scrubBreadcrumb(
  breadcrumb: Breadcrumb,
  routeIdOf: RouteIdResolver = () => undefined,
): Breadcrumb | null {
  if (breadcrumb.category !== undefined && DROPPED_CATEGORIES.has(breadcrumb.category)) return null
  if (breadcrumb.category?.startsWith('ui.')) return null
  const scrubbed: Breadcrumb = { ...breadcrumb }
  if (scrubbed.message !== undefined) scrubbed.message = maskText(stripUrl(scrubbed.message))
  const data = scrubbed.data
  if (data === undefined) return scrubbed
  if (breadcrumb.category === 'navigation') {
    const place = (value: unknown) => {
      if (typeof value !== 'string') return undefined
      const path = pathOfUrl(value)
      return routeIdOf(path) ?? path
    }
    scrubbed.data = { from: place(data.from), to: place(data.to) }
    return scrubbed
  }
  if (breadcrumb.category === 'fetch' || breadcrumb.category === 'xhr') {
    scrubbed.data = {
      ...(typeof data.method === 'string' && { method: data.method }),
      ...(typeof data.url === 'string' && { url: pathOfUrl(data.url) }),
      ...(typeof data.status_code === 'number' && { status_code: data.status_code }),
    }
    return scrubbed
  }
  const kept: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(data)) {
    if (/query|fragment|body|cookie|header/i.test(key)) continue
    kept[key] = key === 'url' && typeof value === 'string' ? pathOfUrl(value) : maskDeep(value)
  }
  scrubbed.data = kept
  return scrubbed
}

/** Frames keep their file without query or fragment; their source lines are masked. */
function scrubFrame(frame: StackFrame): StackFrame {
  const { vars: _vars, ...rest } = frame
  return {
    ...rest,
    ...(rest.abs_path === undefined ? {} : { abs_path: stripUrl(rest.abs_path) }),
    ...(rest.filename === undefined ? {} : { filename: stripUrl(rest.filename) }),
    ...(rest.context_line === undefined ? {} : { context_line: maskText(rest.context_line) }),
    ...(rest.pre_context === undefined ? {} : { pre_context: rest.pre_context.map(maskText) }),
    ...(rest.post_context === undefined ? {} : { post_context: rest.post_context.map(maskText) }),
  }
}

function scrubException(exception: Exception): Exception {
  const scrubbed: Exception = { ...exception }
  if (scrubbed.value !== undefined) scrubbed.value = maskText(scrubbed.value)
  if (scrubbed.stacktrace?.frames !== undefined) {
    scrubbed.stacktrace = {
      ...scrubbed.stacktrace,
      frames: scrubbed.stacktrace.frames.map(scrubFrame),
    }
  }
  return scrubbed
}

/**
 * Removes and masks everything that could identify a person (ADR 0015):
 * - the request keeps only its path (no query string, fragment, headers or cookies), and the
 *   route ID replaces the URL in the transaction and the `route` tag;
 * - the user is `{ id }` only;
 * - exception messages, the message, breadcrumbs and `extra` are masked;
 * - only allowlisted tags and runtime contexts stay.
 */
export function scrubEvent<T extends Event>(
  event: T,
  routeIdOf: RouteIdResolver = () => undefined,
): T {
  if (event.request !== undefined) {
    const path = event.request.url === undefined ? undefined : pathOfUrl(event.request.url)
    event.request = path === undefined ? {} : { url: path }
    const routeId = path === undefined ? undefined : routeIdOf(path)
    if (routeId !== undefined) {
      event.transaction = routeId
      event.tags = { ...event.tags, route: routeId }
    }
  }
  if (event.user !== undefined) {
    const id = event.user.id
    event.user = id === undefined ? {} : { id: String(id) }
  }
  if (event.message !== undefined) event.message = maskText(event.message)
  if (event.transaction !== undefined) event.transaction = stripUrl(event.transaction)
  if (event.exception?.values !== undefined) {
    event.exception.values = event.exception.values.map(scrubException)
  }
  if (event.breadcrumbs !== undefined) {
    event.breadcrumbs = event.breadcrumbs.flatMap((breadcrumb) => {
      const scrubbed = scrubBreadcrumb(breadcrumb, routeIdOf)
      return scrubbed === null ? [] : [scrubbed]
    })
  }
  if (event.extra !== undefined) {
    const masked = maskDeep(event.extra)
    event.extra = typeof masked === 'object' && masked !== null ? { ...masked } : {}
  }
  if (event.tags !== undefined) {
    event.tags = Object.fromEntries(
      Object.entries(event.tags).filter(([key]) => ALLOWED_TAGS.has(key)),
    )
  }
  if (event.contexts !== undefined) {
    event.contexts = Object.fromEntries(
      Object.entries(event.contexts).filter(([key]) => ALLOWED_CONTEXTS.has(key)),
    )
  }
  return event
}
