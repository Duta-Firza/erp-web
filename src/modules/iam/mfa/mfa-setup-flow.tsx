import { CopyIcon, ExternalLinkIcon, InfoIcon } from 'lucide-react'
import { type FormEvent, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useConfirmMfaSetup, useStartMfaSetup } from '@/api/generated/endpoints/me/me'
import type { MfaSetup } from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { FormField } from '@/components/form-field'
import { OTP_LENGTH, OtpInput } from '@/components/otp-input'
import { PasswordInput } from '@/components/password-input'
import { QrCodeImage } from '@/components/qr-code-image'
import { RecoveryCodeList } from '@/components/recovery-code-list'
import { Steps } from '@/components/steps'
import { Button } from '@/components/ui/button'
import { FormAlert, useFormAlert } from '../form-alert'
import { lockMessage } from './lock-message'

type SetupStep = 'install' | 'scan' | 'code' | 'save'

const STEPS: readonly SetupStep[] = ['install', 'scan', 'code', 'save']

interface MfaSetupFlowProps {
  /** The account's email, for the downloaded recovery codes file. */
  email: string
  /** The session signed in more than 10 minutes ago: the password comes first (`reauthRequired`). */
  reauthRequired: boolean
  /** "Selesai" after the codes were saved, or 2FA turned out to be on already. */
  onFinished: () => Promise<void> | void
}

/**
 * The 2FA setup (OPS-05), used by the forced page (`/two-factor-setup`) and the voluntary one
 * (`/account/security/setup`): 1 install an authenticator app (with the password first when the
 * session is not recent), 2 scan the QR code from the API or type the key, 3 enter a code, 4 save
 * the ten recovery codes, shown once. The setup starts when step 1 is done, so its 15 minutes run
 * from there; an expired setup restarts with a new QR code.
 */
export function MfaSetupFlow({ email, reauthRequired, onFinished }: MfaSetupFlowProps) {
  const { t } = useTranslation('iam')
  const { t: tc } = useTranslation()
  const alert = useFormAlert()
  const start = useStartMfaSetup()
  const confirm = useConfirmMfaSetup()
  const [step, setStep] = useState<SetupStep>('install')
  const [askPassword, setAskPassword] = useState(reauthRequired)
  const [password, setPassword] = useState('')
  const [passwordError, setPasswordError] = useState<string>()
  const [setup, setSetup] = useState<MfaSetup>()
  const [code, setCode] = useState('')
  const [codeError, setCodeError] = useState<string>()
  const [codes, setCodes] = useState<string[]>()
  const [saved, setSaved] = useState(false)
  const [savedError, setSavedError] = useState<string>()
  const [notice, setNotice] = useState<string>()
  const codeRef = useRef<HTMLInputElement>(null)

  /** Starts (or restarts) the setup: a new secret and QR code. */
  const begin = async (): Promise<boolean> => {
    alert.clear()
    setPasswordError(undefined)
    if (askPassword && password === '') {
      setPasswordError(tc('passwordConfirm.required'))
      return false
    }
    try {
      const response = await start.mutateAsync({
        data: askPassword ? { currentPassword: password } : {},
      })
      setSetup(response)
      return true
    } catch (error) {
      if (isApiProblem(error) && error.code === 'MFA_ALREADY_ENABLED') {
        await onFinished()
        return false
      }
      setStep('install')
      if (isApiProblem(error) && error.code === 'CURRENT_PASSWORD_REQUIRED') {
        setAskPassword(true)
        setPasswordError(tc('passwordConfirm.required'))
      } else if (isApiProblem(error) && error.code === 'CURRENT_PASSWORD_INVALID') {
        setPassword('')
        setPasswordError(tc('errors.CURRENT_PASSWORD_INVALID'))
      } else if (isApiProblem(error) && error.code === 'TOO_MANY_ATTEMPTS') {
        alert.show(lockMessage(tc, error.retryAfterSeconds))
      } else {
        alert.show(problemMessage(tc, error))
      }
      return false
    }
  }

  const onInstallDone = async (event: FormEvent) => {
    event.preventDefault()
    setNotice(undefined)
    if (await begin()) setStep('scan')
  }

  const sendCode = async (value: string) => {
    if (confirm.isPending) return
    alert.clear()
    setCodeError(undefined)
    if (value.length !== OTP_LENGTH) {
      setCodeError(t('mfa.login.codeRequired'))
      codeRef.current?.focus()
      return
    }
    try {
      const { recoveryCodes } = await confirm.mutateAsync({ data: { code: value } })
      setCodes(recoveryCodes)
      setStep('save')
    } catch (error) {
      setCode('')
      if (isApiProblem(error) && error.code === 'MFA_CODE_INVALID') {
        setCodeError(t('mfa.setup.codeInvalid'))
        codeRef.current?.focus()
      } else if (isApiProblem(error) && error.code === 'MFA_SETUP_NOT_STARTED') {
        // 5 wrong codes or 15 minutes: a new secret, so the app must scan again.
        if (await begin()) {
          setNotice(t('mfa.setup.restarted'))
          setStep('scan')
        }
      } else if (isApiProblem(error) && error.code === 'MFA_ALREADY_ENABLED') {
        await onFinished()
      } else {
        alert.show(problemMessage(tc, error))
      }
    }
  }

  const copyKey = async (secret: string) => {
    try {
      await navigator.clipboard.writeText(secret.replaceAll(' ', ''))
      toast.success(t('mfa.setup.keyCopied'))
    } catch {
      toast.error(t('mfa.setup.keyCopyFailed'))
    }
  }

  const finish = async () => {
    if (!saved) {
      setSavedError(t('mfa.setup.savedRequired'))
      return
    }
    await onFinished()
  }

  const heading = (
    <h2 className="text-base font-semibold">
      {STEPS.indexOf(step) + 1}. {t(`mfa.setup.steps.${step}`)}
    </h2>
  )

  return (
    <div className="grid gap-6">
      <Steps
        label={t('mfa.setup.stepsLabel')}
        steps={STEPS.map((id) => t(`mfa.setup.steps.${id}`))}
        current={STEPS.indexOf(step)}
      />
      {alert.message && <FormAlert ref={alert.ref} message={alert.message} />}
      {notice && (
        <p
          role="status"
          className="flex items-start gap-2 rounded-lg bg-info/12 px-3 py-2.5 text-sm font-medium text-info"
        >
          <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </p>
      )}

      {step === 'install' && (
        <form noValidate onSubmit={(event) => void onInstallDone(event)} className="grid gap-4">
          {heading}
          <p className="text-sm text-pretty">{t('mfa.setup.installText')}</p>
          <p className="text-sm text-pretty text-muted-foreground">{t('mfa.setup.apps')}</p>
          {askPassword && (
            <FormField
              label={tc('passwordConfirm.label')}
              description={tc('passwordConfirm.hint')}
              error={passwordError}
              required
            >
              <PasswordInput
                autoComplete="current-password"
                toggleLabel={tc('passwordConfirm.show')}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </FormField>
          )}
          <Button type="submit" size="lg" className="w-full md:w-fit" disabled={start.isPending}>
            {start.isPending ? t('mfa.setup.starting') : t('mfa.setup.next')}
          </Button>
        </form>
      )}

      {step === 'scan' && setup && (
        <div className="grid gap-4">
          {heading}
          <p className="text-sm text-pretty">{t('mfa.setup.scanText')}</p>
          <QrCodeImage
            src={setup.qrCodeSvg}
            alt={t('mfa.setup.qrAlt')}
            className="justify-self-center"
          />
          {/* Phones: the authenticator on the same device opens the otpauth:// link. */}
          <Button variant="outline" className="md:hidden" asChild>
            <a href={setup.otpauthUri}>
              <ExternalLinkIcon aria-hidden="true" />
              {t('mfa.setup.openInApp')}
            </a>
          </Button>
          <div className="grid gap-2">
            <p className="text-sm font-medium">{t('mfa.setup.manualKey')}</p>
            <div className="flex min-w-0 items-center gap-2">
              <code className="min-w-0 flex-1 rounded-md border bg-muted/50 px-3 py-2 font-mono text-sm break-all select-all">
                {setup.secret}
              </code>
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => void copyKey(setup.secret)}
              >
                <CopyIcon aria-hidden="true" />
                <span className="sr-only">{t('mfa.setup.copyKey')}</span>
              </Button>
            </div>
          </div>
          <div className="flex flex-col-reverse gap-2 md:flex-row">
            <Button type="button" variant="outline" onClick={() => setStep('install')}>
              {t('mfa.setup.back')}
            </Button>
            <Button
              type="button"
              onClick={() => {
                setNotice(undefined)
                setStep('code')
              }}
            >
              {t('mfa.setup.next')}
            </Button>
          </div>
        </div>
      )}

      {step === 'code' && (
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            void sendCode(code)
          }}
          className="grid gap-4"
        >
          {heading}
          <p className="text-sm text-pretty">{t('mfa.setup.codeText')}</p>
          <FormField label={t('mfa.login.code')} error={codeError} required>
            <OtpInput
              ref={codeRef}
              autoFocus
              value={code}
              onValueChange={setCode}
              onComplete={(complete) => void sendCode(complete)}
            />
          </FormField>
          <div className="flex flex-col-reverse gap-2 md:flex-row">
            <Button type="button" variant="outline" onClick={() => setStep('scan')}>
              {t('mfa.setup.back')}
            </Button>
            <Button type="submit" disabled={confirm.isPending}>
              {confirm.isPending ? t('mfa.setup.confirming') : t('mfa.setup.confirm')}
            </Button>
          </div>
        </form>
      )}

      {step === 'save' && codes && (
        <div className="grid gap-4">
          {heading}
          <p className="text-sm text-pretty">{t('mfa.setup.saveText')}</p>
          <RecoveryCodeList codes={codes} fileHeading={t('mfa.setup.fileHeading', { email })} />
          <div className="grid gap-1.5">
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium">
              <input
                type="checkbox"
                className="size-5 shrink-0 accent-primary"
                checked={saved}
                aria-invalid={savedError ? true : undefined}
                aria-describedby={savedError ? 'mfa-saved-error' : undefined}
                onChange={(event) => {
                  setSaved(event.target.checked)
                  setSavedError(undefined)
                }}
              />
              {t('mfa.setup.saved')}
            </label>
            {savedError && (
              <p id="mfa-saved-error" className="text-sm text-destructive">
                {savedError}
              </p>
            )}
          </div>
          <Button type="button" size="lg" className="w-full md:w-fit" onClick={() => void finish()}>
            {t('mfa.setup.finish')}
          </Button>
        </div>
      )}
    </div>
  )
}
