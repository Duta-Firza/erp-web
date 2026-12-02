import type { TFunction } from 'i18next'
import { resources } from '@/i18n/resources'
import { isApiProblem } from './problem'

export interface FieldProblem {
  code: string
  message: string
}

/**
 * The field errors of a `422` problem (`errors[]`), keyed by path, first error per field. Empty when
 * the error is not a validation problem.
 */
export function problemFieldErrors(error: unknown): Record<string, FieldProblem> {
  if (!isApiProblem(error) || !error.problem.errors) return {}
  const byPath: Record<string, FieldProblem> = {}
  for (const entry of error.problem.errors) {
    if (entry.path && !(entry.path in byPath)) {
      byPath[entry.path] = { code: entry.code, message: entry.message }
    }
  }
  return byPath
}

type ErrorCode = keyof (typeof resources)['id']['common']['errors']

function hasMessage(code: string): code is ErrorCode {
  return Object.hasOwn(resources.id.common.errors, code)
}

/**
 * The message to show under a field: the translation of the field error's code (for example
 * `COMPANY_CODE_TAKEN`), or a generic "check this field" for codes without one (zod issue codes,
 * whose API messages are English).
 */
export function fieldErrorMessage(t: TFunction, problem: FieldProblem): string {
  return hasMessage(problem.code) ? t(`errors.${problem.code}`) : t('errors.FIELD_INVALID')
}

/**
 * Puts the API's field errors on the form's fields. Returns whether any field got one, so the
 * caller can fall back to a toast.
 */
export function applyFieldErrors<TField extends string>(
  t: TFunction,
  error: unknown,
  fields: readonly TField[],
  setError: (field: TField, error: { message: string }) => void,
): boolean {
  const byPath = problemFieldErrors(error)
  let applied = false
  for (const field of fields) {
    const problem = byPath[field]
    if (problem) {
      setError(field, { message: fieldErrorMessage(t, problem) })
      applied = true
    }
  }
  return applied
}
