import { CircleCheckIcon, CircleIcon, InfoIcon } from 'lucide-react'
import { useId } from 'react'
import type { UseFormRegisterReturn } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { FormField } from '@/components/form-field'
import { PasswordInput } from '@/components/password-input'
import { cn } from '@/lib/utils'
import { PASSWORD_MIN_LENGTH, passwordEqualsEmail, passwordLength } from './password-policy'

type HintState = 'met' | 'unmet' | 'rule'

interface PasswordPolicyHintsProps {
  /** The password typed so far. */
  password: string
  /** The account's email, when the page knows it; otherwise the rule is listed without a check. */
  email?: string
  id?: string
  className?: string
}

/**
 * The password rules as a checklist that updates while the user types: the length and "not the
 * email" are checked here, "not a common password" only by the API. Each item says in words
 * whether it is met, so colour is never the only signal.
 */
export function PasswordPolicyHints({ password, email, id, className }: PasswordPolicyHintsProps) {
  const { t } = useTranslation('iam')
  // Nothing typed yet: every check is still open.
  const checked = (ok: boolean): HintState => (password !== '' && ok ? 'met' : 'unmet')
  const hints: { key: string; label: string; state: HintState }[] = [
    {
      key: 'length',
      label: t('passwordPolicy.minLength', { count: PASSWORD_MIN_LENGTH }),
      state: checked(passwordLength(password) >= PASSWORD_MIN_LENGTH),
    },
    {
      key: 'email',
      label: t('passwordPolicy.notEmail'),
      state: email ? checked(!passwordEqualsEmail(password, email)) : 'rule',
    },
    { key: 'common', label: t('passwordPolicy.notCommon'), state: 'rule' },
  ]

  return (
    <ul id={id} aria-label={t('passwordPolicy.label')} className={cn('grid gap-1.5', className)}>
      {hints.map((hint) => {
        const Icon =
          hint.state === 'met' ? CircleCheckIcon : hint.state === 'rule' ? InfoIcon : CircleIcon
        return (
          <li
            key={hint.key}
            data-state={hint.state}
            className={cn(
              'flex items-start gap-2 text-sm',
              hint.state === 'met' ? 'text-success' : 'text-muted-foreground',
            )}
          >
            <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>
              {hint.label}
              {hint.state !== 'rule' && (
                <span className="sr-only">
                  {' '}
                  ({hint.state === 'met' ? t('passwordPolicy.met') : t('passwordPolicy.unmet')})
                </span>
              )}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

interface NewPasswordFieldsProps {
  /** The new password typed so far (react-hook-form `watch`), for the checklist. */
  password: string
  email?: string
  passwordField: UseFormRegisterReturn
  confirmField: UseFormRegisterReturn
  passwordError?: string
  confirmError?: string
  /** Defaults to "Kata sandi baru". */
  passwordLabel?: string
}

/**
 * "New password" and "type it again", with the policy checklist under the first field (IAM-02,
 * IAM-03). Both use `autocomplete="new-password"`, so password managers offer a strong one.
 */
export function NewPasswordFields({
  password,
  email,
  passwordField,
  confirmField,
  passwordError,
  confirmError,
  passwordLabel,
}: NewPasswordFieldsProps) {
  const { t } = useTranslation('iam')
  const hintsId = useId()

  return (
    <>
      <div className="grid gap-3">
        <FormField
          label={passwordLabel ?? t('newPassword.password')}
          error={passwordError}
          describedBy={hintsId}
          required
        >
          <PasswordInput
            autoComplete="new-password"
            toggleLabel={t('newPassword.show')}
            {...passwordField}
          />
        </FormField>
        <PasswordPolicyHints id={hintsId} password={password} email={email} />
      </div>
      <FormField label={t('newPassword.confirm')} error={confirmError} required>
        <PasswordInput
          autoComplete="new-password"
          toggleLabel={t('newPassword.showConfirm')}
          {...confirmField}
        />
      </FormField>
    </>
  )
}

/** A hidden username field, so password managers save the new password for the right account. */
export function UsernameHint({ email }: { email: string }) {
  return (
    <input
      type="email"
      name="username"
      autoComplete="username"
      value={email}
      readOnly
      hidden
      tabIndex={-1}
    />
  )
}
