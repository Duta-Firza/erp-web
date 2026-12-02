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

  constructor(problem: Problem, body: unknown = problem) {
    super(problem.detail || problem.title)
    this.problem = problem
    this.body = body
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
