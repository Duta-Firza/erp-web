import { isApiProblem } from './problem'

/**
 * The field errors of a `422` problem (`errors[]`), keyed by path: `{ "name": "too_small" }`.
 * Empty when the error is not a validation problem.
 */
export function problemFieldErrors(
  error: unknown,
): Record<string, { code: string; message: string }> {
  if (!isApiProblem(error) || !error.problem.errors) return {}
  const byPath: Record<string, { code: string; message: string }> = {}
  for (const entry of error.problem.errors) {
    if (entry.path && !(entry.path in byPath)) {
      byPath[entry.path] = { code: entry.code, message: entry.message }
    }
  }
  return byPath
}
