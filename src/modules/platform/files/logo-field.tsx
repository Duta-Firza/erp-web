import { CircleAlertIcon, ImageUpIcon, Trash2Icon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { FilePurpose } from '@/api/generated/model'
import { Avatar } from '@/components/avatar'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { UploadProgress, useImageUploadErrorMessage } from './upload-progress'
import { acceptOf, formatMegabytes, uploadRules } from './upload-rules'
import { useFileUpload } from './use-file-upload'

interface LogoFieldProps {
  label: string
  /** The organisation's name: the preview's initials and alt text. */
  name: string
  /** Overrides the initials, for example a company code. */
  initials?: string
  purpose: Extract<FilePurpose, 'group_logo' | 'company_logo'>
  /** The company a company logo belongs to. */
  companyId?: string
  /** The saved logo's file ID and its (presigned) URL. */
  savedFileId: string | null
  savedUrl: string | null
  /** The form value: the saved ID (unchanged), a newly uploaded file's ID, or `null` (removed). */
  value: string | null
  onChange: (fileId: string | null) => void
  /** The saved logo failed to load (its URL may have expired): refetch it. */
  onImageError?: () => void
  disabled?: boolean
  /** A field error from saving, for example FILE_NOT_FOUND. */
  error?: string
}

/**
 * A logo picker for a form (PLT-02): an avatar-style preview, "Unggah"/"Ganti" and "Hapus", and a
 * progress bar while the file goes straight to storage. The new file's ID becomes the form value;
 * nothing changes until the form is saved. The picker opens the photo library or the files.
 */
export function LogoField({
  label,
  name,
  initials,
  purpose,
  companyId,
  savedFileId,
  savedUrl,
  value,
  onChange,
  onImageError,
  disabled = false,
  error,
}: LogoFieldProps) {
  const { t } = useTranslation('platform')
  const uploadErrorMessage = useImageUploadErrorMessage(purpose)
  const input = useRef<HTMLInputElement>(null)
  const { state, upload, cancel, reset } = useFileUpload({ purpose, companyId })
  // A local preview of the file just uploaded, until the form is saved.
  const [preview, setPreview] = useState<{ fileId: string; url: string }>()
  const rule = uploadRules[purpose]
  const uploading = state.status === 'uploading'

  useEffect(() => () => preview && URL.revokeObjectURL(preview.url), [preview])

  const shown =
    value === null
      ? null
      : value === savedFileId
        ? savedUrl
        : preview?.fileId === value
          ? preview.url
          : null
  const hasLogo = shown !== null

  const onPick = async (file: File | undefined) => {
    if (!file) return
    try {
      const uploaded = await upload(file)
      if (!uploaded) return
      setPreview({ fileId: uploaded.id, url: URL.createObjectURL(file) })
      onChange(uploaded.id)
    } catch {
      // The message is in `state`, shown under the field.
    }
  }

  const failure = state.status === 'failed' ? state.error : undefined
  const message = failure ? uploadErrorMessage(failure) : error

  return (
    <fieldset className="grid min-w-0 gap-3">
      <legend className="mb-3 text-sm leading-none font-medium select-none">{label}</legend>
      <div className="flex min-w-0 flex-wrap items-center gap-4">
        <Avatar
          name={name}
          initials={initials}
          src={shown}
          size="xl"
          onImageError={value === savedFileId ? onImageError : undefined}
        />
        <div className="flex flex-wrap gap-2">
          <input
            ref={input}
            type="file"
            accept={acceptOf(purpose)}
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            disabled={disabled || uploading}
            onChange={(event) => {
              void onPick(event.target.files?.[0])
              // Picking the same file again must fire again.
              event.target.value = ''
            }}
          />
          <Button
            type="button"
            variant="outline"
            disabled={disabled || uploading}
            onClick={() => {
              reset()
              input.current?.click()
            }}
          >
            <ImageUpIcon aria-hidden="true" />
            {hasLogo ? t('logo.replace') : t('logo.upload')}
          </Button>
          {hasLogo && (
            <Button
              type="button"
              variant="ghost"
              className="text-destructive"
              disabled={disabled || uploading}
              onClick={() => {
                reset()
                onChange(null)
              }}
            >
              <Trash2Icon aria-hidden="true" />
              {t('logo.remove')}
            </Button>
          )}
        </div>
      </div>
      {uploading && (
        <UploadProgress
          progress={state.progress}
          label={t('logo.uploading')}
          cancelLabel={t('logo.cancel')}
          onCancel={cancel}
        />
      )}
      <p className={cn('text-sm text-muted-foreground', message && 'sr-only')}>
        {t('logo.hint', { size: formatMegabytes(rule.maxBytes) })}
      </p>
      {message && (
        <p role="alert" className="flex items-start gap-1.5 text-sm font-medium text-destructive">
          <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{message}</span>
        </p>
      )}
      {value !== savedFileId && !uploading && (
        <p className="text-sm text-muted-foreground">{t('logo.unsaved')}</p>
      )}
    </fieldset>
  )
}
