import type { TFunction } from 'i18next'
import { resources } from '@/i18n/resources'
import { isApiProblem } from './problem'

type ErrorMessageCode = Exclude<keyof (typeof resources)['id']['common']['errors'], 'default'>

function hasMessage(code: string): code is ErrorMessageCode {
  return code !== 'default' && Object.hasOwn(resources.id.common.errors, code)
}

/**
 * The user-facing message for a failed request: the translation of the problem's `code`
 * (`errors.<CODE>` in the common namespace), or a generic message for unknown codes and non-API
 * errors. Add a translation when the API introduces a code users can act on.
 */
export function problemMessage(t: TFunction, error: unknown): string {
  if (isApiProblem(error) && hasMessage(error.code)) return t(`errors.${error.code}`)
  return t('errors.default')
}
