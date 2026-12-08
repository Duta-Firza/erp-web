import { currentLanguage } from '@/i18n'
import { uuidv7 } from '@/lib/uuid'
import { notifyMfaSetupRequired } from '@/modules/iam/session-events'
import type { Problem } from './generated/model'
import { ApiProblem, clientProblemCodes, isProblemDocument, parseRetryAfter } from './problem'

/*
 * The fetch wrapper ("mutator") behind every generated API call (src/api/generated). It:
 * - calls the API on the same origin (`/api/...`; the dev server and the production reverse proxy
 *   forward it), with the session cookie (`credentials: 'include'`);
 * - sends an `X-Request-Id` (UUIDv7) per request, `Accept-Language` and, once the tenant context
 *   exists, `X-Company-Id`;
 * - sends and parses JSON;
 * - throws every failure as an `ApiProblem` carrying the RFC 9457 problem document. Aborts (React
 *   Query cancelling a request) are rethrown unchanged;
 * - raises the "set up 2FA first" signal on `403 MFA_SETUP_REQUIRED` (OPS-05).
 */

type CompanyIdProvider = () => string | undefined

let companyIdProvider: CompanyIdProvider | undefined

/**
 * Seam for the tenant context (ORG-03). The `$company` route will register a provider that returns
 * the active company's ID, and every request then carries `X-Company-Id`. Pass `undefined` to
 * remove it (for example on leaving company-scoped routes).
 */
export function setCompanyIdProvider(provider: CompanyIdProvider | undefined): void {
  companyIdProvider = provider
}

/** Tells orval that generated hooks reject with `ApiProblem`, whatever the documented error body. */
export type ErrorType<_ErrorBody> = ApiProblem

function isJsonContentType(contentType: string | null): boolean {
  return contentType !== null && /\bjson\b/i.test(contentType)
}

async function readBody(response: Response): Promise<unknown> {
  if (response.status === 204 || response.status === 205) return undefined
  const text = await response.text()
  if (text === '') return undefined
  if (!isJsonContentType(response.headers.get('content-type'))) return text
  try {
    return JSON.parse(text) as unknown
  } catch {
    return text
  }
}

function syntheticProblem(
  code: string,
  status: number,
  title: string,
  instance: string,
  requestId: string,
): Problem {
  return { type: 'about:blank', title, status, code, detail: title, instance, requestId }
}

/** By name, not `instanceof DOMException`: the error can come from another realm. */
function isAbortError(error: unknown, signal: AbortSignal | null | undefined): boolean {
  if (signal?.aborted) return true
  return (
    typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError'
  )
}

/** Sends a request with the API's headers; network failures become `NETWORK_ERROR`. */
async function send(
  url: string,
  options: RequestInit,
  accept: string,
): Promise<{ response: Response; target: URL; requestId: string }> {
  // Resolve against the page origin: same-origin in the browser, and absolute for fetch in tests.
  const target = new URL(url, window.location.origin)
  const requestId = uuidv7()
  const headers = new Headers(options.headers)
  headers.set('Accept', accept)
  headers.set('Accept-Language', currentLanguage())
  headers.set('X-Request-Id', requestId)
  const companyId = companyIdProvider?.()
  if (companyId) headers.set('X-Company-Id', companyId)
  if (typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  try {
    const response = await fetch(target, { ...options, headers, credentials: 'include' })
    return { response, target, requestId }
  } catch (error) {
    if (isAbortError(error, options.signal)) throw error
    throw new ApiProblem(
      syntheticProblem(clientProblemCodes.network, 0, 'Network error', target.pathname, requestId),
    )
  }
}

/** The `ApiProblem` of an error response. */
async function problemOf(response: Response, target: URL, requestId: string): Promise<ApiProblem> {
  const body = await readBody(response)
  const retryAfter = parseRetryAfter(response.headers.get('Retry-After'))
  if (isProblemDocument(body)) {
    // OPS-05: the account must set up 2FA before anything else; the app opens the setup page.
    if (body.code === 'MFA_SETUP_REQUIRED') notifyMfaSetupRequired()
    return new ApiProblem(body, body, retryAfter)
  }
  return new ApiProblem(
    syntheticProblem(
      clientProblemCodes.unexpectedResponse,
      response.status,
      response.statusText || `HTTP ${response.status}`,
      target.pathname,
      response.headers.get('X-Request-Id') ?? requestId,
    ),
    body,
    retryAfter,
  )
}

/** The file name in a `Content-Disposition` header, if any (RFC 6266, UTF-8 form first). */
export function fileNameOf(disposition: string | null): string | undefined {
  if (!disposition) return undefined
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1]
  if (encoded) {
    try {
      return decodeURIComponent(encoded.trim())
    } catch {
      // Fall back to the plain form.
    }
  }
  return /filename="?([^";]+)"?/i.exec(disposition)?.[1]?.trim()
}

/**
 * Downloads a file from the API (a template, a report) with the same headers as every call, so
 * tenant endpoints get `X-Company-Id`. Errors are thrown as `ApiProblem`, like `apiFetch`.
 */
export async function apiDownload(
  url: string,
  options: RequestInit = {},
): Promise<{ blob: Blob; fileName: string | undefined }> {
  const { response, target, requestId } = await send(url, options, '*/*, application/problem+json')
  if (!response.ok) throw await problemOf(response, target, requestId)
  return {
    blob: await response.blob(),
    fileName: fileNameOf(response.headers.get('Content-Disposition')),
  }
}

export async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const { response, target, requestId } = await send(
    url,
    options,
    'application/json, application/problem+json',
  )
  if (!response.ok) throw await problemOf(response, target, requestId)
  return (await readBody(response)) as T
}
