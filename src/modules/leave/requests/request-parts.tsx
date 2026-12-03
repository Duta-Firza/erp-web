import { FileTextIcon, PaperclipIcon, XIcon } from 'lucide-react'
import { useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { UploadedFile } from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { useActiveCompany } from '@/app/navigation'
import { Button } from '@/components/ui/button'
import { formatDayRange } from '@/lib/format'
import { formatDay } from '@/modules/people/dates'
import {
  UploadProgress,
  useImageUploadErrorMessage,
} from '@/modules/platform/files/upload-progress'
import { acceptOf } from '@/modules/platform/files/upload-rules'
import { useFileUpload } from '@/modules/platform/files/use-file-upload'

const KNOWN_ERRORS = [
  'NOT_AN_EMPLOYEE',
  'LEAVE_TYPE_UNAVAILABLE',
  'LEAVE_NOT_ELIGIBLE',
  'LEAVE_RANGE_INVALID',
  'LEAVE_RANGE_TOO_LONG',
  'LEAVE_OUTSIDE_EMPLOYMENT',
  'LEAVE_BEFORE_START_DATE',
  'LEAVE_HALF_DAY_NOT_ALLOWED',
  'LEAVE_NO_WORKING_DAYS',
  'LEAVE_NOTICE_TOO_SHORT',
  'LEAVE_BACKDATE_TOO_FAR',
  'LEAVE_MAX_DAYS_EXCEEDED',
  'LEAVE_PERIOD_LIMIT_EXCEEDED',
  'LEAVE_ATTACHMENT_REQUIRED',
  'LEAVE_ATTACHMENT_NOT_ALLOWED',
  'ATTACHMENT_INVALID',
  'HANDOVER_INVALID',
  'LEAVE_BALANCE_INSUFFICIENT',
  'LEAVE_OVERLAP',
] as const

type LeaveErrorCode = (typeof KNOWN_ERRORS)[number]

/** A rule a request breaks (LEV-04): a code and its members, from the preview or a refusal. */
export type LeaveRuleError = { code: string } & Record<string, unknown>

/** The error of a refused submission, shaped like a preview error. */
export function ruleErrorOf(error: unknown): LeaveRuleError | undefined {
  if (!isApiProblem(error)) return undefined
  const body = typeof error.body === 'object' && error.body !== null ? error.body : {}
  return { ...(body as Record<string, unknown>), code: error.code }
}

/** The message of a broken rule, with its members (dates, days) in the user's language. */
export function useLeaveErrorMessage() {
  const { t, i18n } = useTranslation('leave')
  const language = i18n.resolvedLanguage ?? 'id'
  const day = (value: unknown) => (typeof value === 'string' ? formatDay(value, language) : '')
  return (error: LeaveRuleError): string => {
    const code = KNOWN_ERRORS.find((candidate) => candidate === error.code) as
      | LeaveErrorCode
      | undefined
    if (!code) return t('request.errors.unknown')
    return t(`request.errors.${code}`, {
      eligibleFrom: day(error.eligibleFrom),
      earliestStartDate: day(error.earliestStartDate),
      leaveStartDate: day(error.leaveStartDate),
      maxDays: error.maxDays,
      limitDays: error.limitDays,
      usedDays: error.usedDays,
      available: error.available,
      requested: error.requested,
      year: typeof error.periodStart === 'string' ? error.periodStart.slice(0, 4) : '',
    })
  }
}

/** "10–12 Des 2026" or "½ hari (pagi)" for a leave's dates. */
export function useLeaveDates() {
  const { t, i18n } = useTranslation('leave')
  const language = i18n.resolvedLanguage ?? 'id'
  return (leave: {
    startDate: string
    endDate: string
    halfDayPart: 'first_half' | 'second_half' | null
  }) => {
    const range = formatDayRange(leave.startDate, leave.endDate, language)
    return leave.halfDayPart
      ? `${range} · ${t('request.halfAmount')} (${t(`request.parts.${leave.halfDayPart}`).toLowerCase()})`
      : range
  }
}

interface AttachmentFieldProps {
  value: (Pick<UploadedFile, 'id'> & { fileName: string }) | null
  onChange: (file: (Pick<UploadedFile, 'id'> & { fileName: string }) | null) => void
  required: boolean
  error?: string
  disabled?: boolean
}

/**
 * A request's attachment (LEV-04, ATT-12): one PDF or photo, taken with the camera or picked from
 * the files, uploaded straight to storage with progress (PLT-02, `request_attachment`).
 */
export function AttachmentField({
  value,
  onChange,
  required,
  error,
  disabled,
}: AttachmentFieldProps) {
  const { t } = useTranslation('leave')
  const { t: tc } = useTranslation()
  const company = useActiveCompany()
  const inputId = useId()
  const input = useRef<HTMLInputElement>(null)
  const uploader = useFileUpload({ purpose: 'request_attachment', companyId: company?.id })
  const uploadError = useImageUploadErrorMessage('request_attachment')
  const failure = uploader.state.status === 'failed' ? uploadError(uploader.state.error) : undefined

  return (
    <fieldset className="grid min-w-0 gap-2" aria-describedby={`${inputId}-hint`}>
      <legend className="mb-2 text-sm font-medium">
        {t('request.attachment')}
        {required && (
          <>
            <span aria-hidden="true" className="ml-1 text-destructive">
              *
            </span>
            <span className="sr-only">({tc('form.required')})</span>
          </>
        )}
      </legend>
      <input
        ref={input}
        id={inputId}
        type="file"
        accept={acceptOf('request_attachment')}
        aria-label={t('request.attachmentChoose')}
        className="sr-only"
        tabIndex={-1}
        disabled={disabled}
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (!file) return
          void uploader
            .upload(file)
            .then((uploaded) => {
              if (uploaded) onChange({ id: uploaded.id, fileName: file.name })
            })
            .catch(() => undefined)
        }}
      />
      {uploader.state.status === 'uploading' ? (
        <UploadProgress
          progress={uploader.state.progress}
          label={t('request.attachmentUploading', {
            progress: Math.round(uploader.state.progress * 100),
          })}
          cancelLabel={tc('actions.cancel')}
          onCancel={uploader.cancel}
        />
      ) : value ? (
        <div className="flex min-h-11 items-center gap-2 rounded-md border px-3 py-1.5">
          <FileTextIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-sm">{value.fileName}</span>
          <Button
            type="button"
            variant="ghost"
            disabled={disabled}
            onClick={() => input.current?.click()}
          >
            {t('request.attachmentReplace')}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t('request.attachmentRemove')}
            disabled={disabled}
            onClick={() => onChange(null)}
          >
            <XIcon aria-hidden="true" />
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          variant="outline"
          className="justify-self-start"
          disabled={disabled}
          onClick={() => input.current?.click()}
        >
          <PaperclipIcon aria-hidden="true" />
          {t('request.attachmentChoose')}
        </Button>
      )}
      <p id={`${inputId}-hint`} className="text-sm text-muted-foreground">
        {required ? t('request.attachmentRequired') : t('request.attachmentHint')}
      </p>
      {(failure || error) && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {failure ?? error}
        </p>
      )}
    </fieldset>
  )
}
