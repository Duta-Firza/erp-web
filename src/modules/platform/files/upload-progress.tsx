import { XIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { fieldErrorMessage, problemFieldErrors } from '@/api/field-errors'
import type { FilePurpose } from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { Button } from '@/components/ui/button'
import { formatMegabytes, uploadRules } from './upload-rules'

interface UploadProgressProps {
  /** 0 to 1. */
  progress: number
  /** The progress bar's accessible name, for example "Mengunggah logo". */
  label: string
  /** The cancel button's accessible name. */
  cancelLabel: string
  onCancel: () => void
}

/** The progress of a direct upload to storage (PLT-02), with a cancel button (44 px). */
export function UploadProgress({ progress, label, cancelLabel, onCancel }: UploadProgressProps) {
  const percent = Math.round(progress * 100)
  return (
    <div className="flex items-center gap-3">
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-muted"
      >
        <div
          className="h-full rounded-full bg-primary transition-[width] motion-reduce:transition-none"
          style={{ width: `${percent}%` }}
        />
      </div>
      <span className="w-10 text-right text-sm text-muted-foreground tabular-nums">{percent}%</span>
      <Button type="button" variant="ghost" size="icon" aria-label={cancelLabel} onClick={onCancel}>
        <XIcon aria-hidden="true" />
      </Button>
    </div>
  )
}

/**
 * The message for a failed image upload (logos, photos): the file checks made in the browser and
 * by the API share their codes, so one map serves both. A file the API refused when it was saved
 * comes back as a field error (for example `avatarFileId` · FILE_NOT_FOUND): pass that field.
 */
export function useImageUploadErrorMessage(purpose: FilePurpose) {
  const { t } = useTranslation('platform')
  const { t: tc } = useTranslation()
  const rule = uploadRules[purpose]
  return (problem: unknown, field?: string): string => {
    const fieldError = field ? problemFieldErrors(problem)[field] : undefined
    if (fieldError) return fieldErrorMessage(tc, fieldError)
    if (!isApiProblem(problem)) return problemMessage(tc, problem)
    switch (problem.code) {
      case 'FILE_TYPE_NOT_ALLOWED':
        return t('logo.typeNotAllowed')
      case 'FILE_TOO_LARGE':
        return t('logo.tooLarge', { size: formatMegabytes(rule.maxBytes) })
      case 'FILE_EMPTY':
        return t('logo.empty')
      case 'FILE_CONTENT_MISMATCH':
        return t('logo.contentMismatch')
      case 'UPLOAD_FAILED':
        return t('logo.uploadFailed')
      default:
        return problemMessage(tc, problem)
    }
  }
}
