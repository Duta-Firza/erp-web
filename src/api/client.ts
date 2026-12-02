import { currentLanguage } from '@/i18n'
import { uuidv7 } from '@/lib/uuid'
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
 *   Query cancelling a request) are rethrown unchanged.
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

export async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  // Resolve against the page origin: same-origin in the browser, and absolute for fetch in tests.
  const target = new URL(url, window.location.origin)
  const requestId = uuidv7()
  const headers = new Headers(options.headers)
  headers.set('Accept', 'application/json, application/problem+json')
  headers.set('Accept-Language', currentLanguage())
  headers.set('X-Request-Id', requestId)
  const companyId = companyIdProvider?.()
  if (companyId) headers.set('X-Company-Id', companyId)
  if (typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  let response: Response
  try {
    response = await fetch(target, { ...options, headers, credentials: 'include' })
  } catch (error) {
    if (isAbortError(error, options.signal)) throw error
    throw new ApiProblem(
      syntheticProblem(clientProblemCodes.network, 0, 'Network error', target.pathname, requestId),
    )
  }

  const body = await readBody(response)
  if (response.ok) return body as T

  const retryAfter = parseRetryAfter(response.headers.get('Retry-After'))
  if (isProblemDocument(body)) throw new ApiProblem(body, body, retryAfter)
  throw new ApiProblem(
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
