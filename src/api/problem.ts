import type { Problem } from './generated/model'

/** Codes the client itself produces when there is no problem document from the API. */
export const clientProblemCodes = {
  /** The request never got a response: offline, DNS, connection refused, CORS. */
  network: 'NETWORK_ERROR',
  /** The response was an error without a problem+json body (for example a proxy's 502 page). */
  unexpectedResponse: 'UNEXPECTED_RESPONSE',
} as const

/**
 * An error response from the API, as an `Error`. It carries the RFC 9457 problem document (the
 * generated `Problem` type) and exposes `status` and `code`: `code` is the stable value the UI maps
 * to an i18n message, and `status` drives the query retry policy (no retries on 4xx).
 */
export class ApiProblem extends Error {
  override readonly name = 'ApiProblem'
  readonly problem: Problem
  /** The full response body, including fields beyond `Problem` (for example readiness `checks`). */
  readonly body: unknown
  /** Seconds from the `Retry-After` header (429 and 503 responses), when the API sent one. */
  readonly retryAfterSeconds: number | undefined

  constructor(problem: Problem, body: unknown = problem, retryAfterSeconds?: number) {
    super(problem.detail || problem.title)
    this.problem = problem
    this.body = body
    this.retryAfterSeconds = retryAfterSeconds
  }

  get status(): number {
    return this.problem.status
  }

  get code(): string {
    return this.problem.code
  }

  get requestId(): string {
    return this.problem.requestId
  }
}

export function isApiProblem(error: unknown): error is ApiProblem {
  return error instanceof ApiProblem
}

/** Whether a parsed response body has the shape of a problem document. */
export function isProblemDocument(body: unknown): body is Problem {
  if (typeof body !== 'object' || body === null) return false
  const candidate = body as Record<string, unknown>
  return (
    typeof candidate.code === 'string' &&
    typeof candidate.status === 'number' &&
    typeof candidate.title === 'string'
  )
}

/**
 * Parses a `Retry-After` header: either delay seconds or an HTTP date. Returns whole seconds from
 * `now`, or `undefined` when the header is missing or invalid.
 */
export function parseRetryAfter(value: string | null, now = Date.now()): number | undefined {
  if (value === null || value.trim() === '') return undefined
  const trimmed = value.trim()
  if (/^\d+$/.test(trimmed)) return Number(trimmed)
  const date = Date.parse(trimmed)
  if (Number.isNaN(date)) return undefined
  return Math.max(0, Math.ceil((date - now) / 1000))
}
