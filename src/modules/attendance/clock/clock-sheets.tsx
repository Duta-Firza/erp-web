import { CircleHelpIcon, LocateFixedIcon, RefreshCwIcon, SendIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FormField } from '@/components/form-field'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import type { PositionErrorReason } from '@/lib/use-current-position'
import { PrivacyLink } from '@/modules/privacy/privacy-link'

/** The longest note a clock event takes (ATT-04). */
export const NOTE_MAX_LENGTH = 500

interface LowAccuracySheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  accuracyM: number
  thresholdM: number
  onRetry: () => void
  onSendAnyway: () => void
}

/**
 * The fix is less accurate than the company's threshold (ATT-04): try again, or send it anyway
 * (the event is accepted with the `low_accuracy` flag). A bottom sheet on phones.
 */
export function LowAccuracySheet({
  open,
  onOpenChange,
  accuracyM,
  thresholdM,
  onRetry,
  onSendAnyway,
}: LowAccuracySheetProps) {
  const { t } = useTranslation('attendance')
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('lowAccuracy.title', { meters: Math.round(accuracyM) })}
      description={t('lowAccuracy.description', { threshold: thresholdM })}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onSendAnyway}>
            <SendIcon aria-hidden="true" />
            {t('lowAccuracy.sendAnyway')}
          </Button>
          <Button type="button" onClick={onRetry}>
            <RefreshCwIcon aria-hidden="true" />
            {t('lowAccuracy.retry')}
          </Button>
        </>
      }
    >
      <ul className="grid list-disc gap-1.5 pl-5 text-sm text-muted-foreground">
        <li>{t('lowAccuracy.tipOutside')}</li>
        <li>{t('lowAccuracy.tipGps')}</li>
        <li>{t('lowAccuracy.tipWait')}</li>
      </ul>
    </ResponsiveDialog>
  )
}

interface LocationHelpSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Why there is no position. */
  reason: PositionErrorReason
  /** The company requires a location: nothing was sent. */
  requireLocation: boolean
  /** Asks for the position again. */
  onRetry?: () => void
}

/**
 * How to allow the location (ATT-04): why there is no position, then the steps for Android Chrome
 * and iOS Safari. A bottom sheet on phones, a dialog from 768 px.
 */
export function LocationHelpSheet({
  open,
  onOpenChange,
  reason,
  requireLocation,
  onRetry,
}: LocationHelpSheetProps) {
  const { t } = useTranslation('attendance')
  const androidId = useId()
  const iosId = useId()
  const steps = (platform: 'android' | 'ios') =>
    [1, 2, 3, 4].map((step) => t(`locationHelp.${platform}.step${step as 1 | 2 | 3 | 4}`))

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('locationHelp.title')}
      description={t(`locationHelp.reason.${reason}`)}
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t('locationHelp.close')}
          </Button>
          {onRetry && (
            <Button type="button" onClick={onRetry}>
              <LocateFixedIcon aria-hidden="true" />
              {t('locationHelp.retry')}
            </Button>
          )}
        </>
      }
    >
      <div className="grid gap-5">
        <p className="rounded-lg bg-info/12 px-3 py-2.5 text-sm font-medium text-info">
          {requireLocation ? t('locationHelp.notSent') : t('locationHelp.sentWithout')}
        </p>
        {(['android', 'ios'] as const).map((platform) => (
          <section
            key={platform}
            aria-labelledby={platform === 'android' ? androidId : iosId}
            className="grid gap-2"
          >
            <h3 id={platform === 'android' ? androidId : iosId} className="text-base font-semibold">
              {t(`locationHelp.${platform}.title`)}
            </h3>
            <ol className="grid list-decimal gap-1.5 pl-5 text-sm">
              {steps(platform).map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </ResponsiveDialog>
  )
}

interface ConsentSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** How long coordinates are kept (`locationRetentionDays`). */
  retentionDays: number | undefined
  pending: boolean
  onAccept: () => void
}

/**
 * What is collected and why, before the first clock-in in a company (ATT-04): "Saya mengerti"
 * records the consent and continues the clock-in. A bottom sheet on phones, a dialog from 768 px.
 */
export function ConsentSheet({
  open,
  onOpenChange,
  retentionDays,
  pending,
  onAccept,
}: ConsentSheetProps) {
  const { t } = useTranslation('attendance')
  const sections = [
    { id: 'what', text: t('consent.what') },
    { id: 'why', text: t('consent.why') },
    { id: 'who', text: t('consent.who') },
    {
      id: 'howLong',
      text:
        retentionDays === undefined
          ? t('consent.howLongUnknown')
          : t('consent.howLong', { count: retentionDays }),
    },
  ] as const

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('consent.title')}
      description={t('consent.description')}
      footer={
        <Button type="button" disabled={pending} onClick={onAccept}>
          {t('consent.accept')}
        </Button>
      }
    >
      <dl className="grid gap-4">
        {sections.map((section) => (
          <div key={section.id} className="grid gap-1">
            <dt className="text-sm font-semibold">{t(`consent.headings.${section.id}`)}</dt>
            <dd className="text-sm text-muted-foreground">{section.text}</dd>
          </div>
        ))}
      </dl>
      <PrivacyLink newTab className="justify-self-start" />
    </ResponsiveDialog>
  )
}

interface NoteSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The company asks for a note on this flagged event (`NOTE_REQUIRED`). */
  required: boolean
  /** Why it is flagged, for example "Di luar lokasi kerja". */
  flagsLabel?: string
  initialNote: string
  /** Saves the note: for a required note, the event is sent again with it. */
  onSubmit: (note: string) => void
  pending?: boolean
}

/**
 * A note for the clock event (ATT-04): optional ("Tambah catatan" before sending), or required
 * when the company asks for one on a flagged event; then the same request is sent again with it.
 */
export function NoteSheet({
  open,
  onOpenChange,
  required,
  flagsLabel,
  initialNote,
  onSubmit,
  pending = false,
}: NoteSheetProps) {
  const { t } = useTranslation('attendance')
  const formId = useId()
  const [note, setNote] = useState(initialNote)
  const [error, setError] = useState<string>()

  useEffect(() => {
    if (open) {
      setNote(initialNote)
      setError(undefined)
    }
  }, [open, initialNote])

  const submit = () => {
    const trimmed = note.trim()
    if (required && trimmed === '') {
      setError(t('note.requiredError'))
      return
    }
    onSubmit(trimmed)
  }

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={required ? t('note.requiredTitle') : t('note.title')}
      description={
        required
          ? t('note.requiredDescription', { flags: flagsLabel ?? t('note.flaggedFallback') })
          : t('note.description')
      }
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t('note.cancel')}
          </Button>
          <Button type="submit" form={formId} disabled={pending}>
            {required ? t('note.send') : t('note.save')}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <FormField
          label={t('note.label')}
          description={t('note.counter', { count: note.length, max: NOTE_MAX_LENGTH })}
          error={error}
          required={required}
        >
          <Textarea
            rows={4}
            maxLength={NOTE_MAX_LENGTH}
            value={note}
            onChange={(event) => {
              setNote(event.target.value)
              if (error) setError(undefined)
            }}
          />
        </FormField>
      </form>
    </ResponsiveDialog>
  )
}

/** The small "how do I allow location?" link under the GPS status line. */
export function LocationHelpButton({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation('attendance')
  return (
    <Button
      type="button"
      variant="link"
      className="h-11 self-start px-0 lg:h-9 lg:px-0"
      onClick={onClick}
    >
      <CircleHelpIcon aria-hidden="true" />
      {t('locationHelp.open')}
    </Button>
  )
}
