import { ImageIcon, ImageUpIcon, XIcon } from 'lucide-react'
import { useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  UploadProgress,
  useImageUploadErrorMessage,
} from '@/modules/platform/files/upload-progress'
import { acceptOf } from '@/modules/platform/files/upload-rules'
import { useFileUpload } from '@/modules/platform/files/use-file-upload'

export interface Screenshot {
  id: string
  fileName: string
}

interface ScreenshotFieldProps {
  value: Screenshot | null
  onChange: (value: Screenshot | null) => void
  error?: string
  disabled?: boolean
}

/**
 * The optional screenshot of "Kirim masukan" (OPS-06): one PNG, JPEG or WebP image of at most
 * 5 MB from the photo library or the files, uploaded straight to storage with progress (PLT-02,
 * `feedback_attachment`, a group file of the reporter). Pick, replace or remove.
 */
export function ScreenshotField({ value, onChange, error, disabled }: ScreenshotFieldProps) {
  const { t } = useTranslation('help')
  const { t: tc } = useTranslation()
  const inputId = useId()
  const input = useRef<HTMLInputElement>(null)
  const uploader = useFileUpload({ purpose: 'feedback_attachment' })
  const uploadError = useImageUploadErrorMessage('feedback_attachment')
  const failure =
    uploader.state.status === 'failed' ? uploadError(uploader.state.error) : (error ?? undefined)

  return (
    <fieldset className="grid min-w-0 gap-2" aria-describedby={`${inputId}-hint`}>
      <legend className="mb-1 text-sm font-medium">{t('feedback.screenshot.label')}</legend>
      <p id={`${inputId}-hint`} className="text-sm text-pretty text-muted-foreground">
        {t('feedback.screenshot.hint')}
      </p>
      <input
        ref={input}
        id={inputId}
        type="file"
        accept={acceptOf('feedback_attachment')}
        aria-label={t('feedback.screenshot.choose')}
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
          label={t('feedback.screenshot.uploading')}
          cancelLabel={tc('actions.cancel')}
          onCancel={uploader.cancel}
        />
      ) : value ? (
        <div className="flex min-h-11 items-center gap-2 rounded-md border px-3 py-1.5">
          <ImageIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-sm">{value.fileName}</span>
          <Button
            type="button"
            variant="ghost"
            disabled={disabled}
            onClick={() => input.current?.click()}
          >
            {t('feedback.screenshot.replace')}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t('feedback.screenshot.remove')}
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
          <ImageUpIcon aria-hidden="true" />
          {t('feedback.screenshot.choose')}
        </Button>
      )}
      {failure && (
        <p className="text-sm text-destructive" role="alert">
          {failure}
        </p>
      )}
    </fieldset>
  )
}
