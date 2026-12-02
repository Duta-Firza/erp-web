import type { TFunction } from 'i18next'
import { z } from 'zod'
import { isApiProblem } from '@/api/problem'

/*
 * The password policy (security.md, ORG-01, IAM-02): at least 10 characters, not on the common
 * list, and not equal to the email. The web app checks what it can before submitting; the common
 * list is checked by the API only (it is not shipped to the browser).
 */

export const PASSWORD_MIN_LENGTH = 10
/** The API's upper bound, so nobody can make the server hash megabytes. */
export const PASSWORD_MAX_LENGTH = 1024

/** Length in characters (code points), as the API counts it. */
export function passwordLength(password: string): number {
  return Array.from(password).length
}

/** Whether the password is the email itself (ignoring case and surrounding spaces). */
export function passwordEqualsEmail(password: string, email: string | undefined): boolean {
  if (!email || email.trim() === '') return false
  return password.trim().toLowerCase() === email.trim().toLowerCase()
}

/** A new password that meets the checks the browser can make. */
export function newPasswordSchema(t: TFunction<'iam'>, email?: string) {
  return z
    .string()
    .min(1, { error: t('newPassword.required') })
    .refine((value) => passwordLength(value) >= PASSWORD_MIN_LENGTH, {
      error: t('newPassword.tooShort', { count: PASSWORD_MIN_LENGTH }),
    })
    .refine((value) => passwordLength(value) <= PASSWORD_MAX_LENGTH, {
      error: t('newPassword.tooLong', { count: PASSWORD_MAX_LENGTH }),
    })
    .refine((value) => !passwordEqualsEmail(value, email), {
      error: t('newPassword.sameAsEmail'),
    })
}

/** The "type it again" field: required here, compared with the new password by the form. */
export function confirmPasswordSchema(t: TFunction<'iam'>) {
  return z.string().min(1, { error: t('newPassword.confirmRequired') })
}

/**
 * The message for the API's `422 PASSWORD_POLICY_VIOLATED`, whose field errors carry the problem
 * as their code (`too_short`, `too_long`, `too_common`, `same_as_email`). `undefined` for any other
 * error. "Too common" can only come from the API, which holds the list.
 */
export function passwordPolicyMessage(t: TFunction<'iam'>, error: unknown): string | undefined {
  if (!isApiProblem(error) || error.code !== 'PASSWORD_POLICY_VIOLATED') return undefined
  switch (error.problem.errors?.[0]?.code) {
    case 'too_short':
      return t('newPassword.tooShort', { count: PASSWORD_MIN_LENGTH })
    case 'too_long':
      return t('newPassword.tooLong', { count: PASSWORD_MAX_LENGTH })
    case 'too_common':
      return t('newPassword.tooCommon')
    case 'same_as_email':
      return t('newPassword.sameAsEmail')
    default:
      return t('newPassword.policy')
  }
}
