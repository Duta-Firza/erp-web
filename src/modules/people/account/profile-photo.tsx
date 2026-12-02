import { CircleAlertIcon, ImageUpIcon, Trash2Icon } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useUpdateMe } from '@/api/generated/endpoints/me/me'
import type { MeUser } from '@/api/generated/model'
import { Avatar } from '@/components/avatar'
import { ConfirmSheet } from '@/components/confirm-sheet'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { refetchOnImageError } from '@/lib/presigned-image'
import { cn } from '@/lib/utils'
import {
  UploadProgress,
  useImageUploadErrorMessage,
} from '@/modules/platform/files/upload-progress'
import { acceptOf, formatMegabytes, uploadRules } from '@/modules/platform/files/upload-rules'
import { useFileUpload } from '@/modules/platform/files/use-file-upload'
import { useApplySavedUser } from './use-apply-saved-user'

interface ProfilePhotoProps {
  user: MeUser
  /** The `/me` query: its photo URL is presigned and expires, so a broken photo refetches it. */
  meQuery: Parameters<typeof refetchOnImageError>[0]
}

/**
 * The person's photo (PPL-05): "Ganti foto" uploads straight to storage (PLT-02, purpose `avatar`)
 * and saves it to the account at once; "Hapus foto" asks first, then goes back to the initials.
 * The old photo is soft-deleted by the API.
 */
export function ProfilePhoto({ user, meQuery }: ProfilePhotoProps) {
  const { t } = useTranslation('people')
  const uploadErrorMessage = useImageUploadErrorMessage('avatar')
  const input = useRef<HTMLInputElement>(null)
  const { state, upload, cancel, reset } = useFileUpload({ purpose: 'avatar' })
  const update = useUpdateMe()
  const applySavedUser = useApplySavedUser()
  const [saveError, setSaveError] = useState<unknown>()
  const [confirmRemove, setConfirmRemove] = useState(false)
  const busy = state.status === 'uploading' || update.isPending
  const hasPhoto = user.avatarUrl !== null

  const save = async (avatarFileId: string | null) => {
    try {
      applySavedUser(await update.mutateAsync({ data: { avatarFileId } }))
    } catch (error) {
      setSaveError(error)
      return false
    }
    return true
  }

  const onPick = async (file: File | undefined) => {
    if (!file) return
    setSaveError(undefined)
    let uploaded: Awaited<ReturnType<typeof upload>>
    try {
      uploaded = await upload(file)
    } catch {
      return // The message is in `state`, shown below.
    }
    if (uploaded && (await save(uploaded.id))) toast.success(t('account.photo.saved'))
  }

  const onRemove = async () => {
    reset()
    setSaveError(undefined)
    if (await save(null)) toast.success(t('account.photo.removed'))
  }

  const failure = state.status === 'failed' ? state.error : saveError
  const message = failure ? uploadErrorMessage(failure, 'avatarFileId') : undefined
  const rule = uploadRules.avatar

  return (
    <section aria-labelledby="account-photo" className="grid gap-3">
      <h2 id="account-photo" className="sr-only">
        {t('account.photo.label')}
      </h2>
      <Card>
        <CardContent className="grid gap-4">
          <div className="flex min-w-0 flex-wrap items-center gap-4">
            <Avatar
              name={user.fullName}
              src={user.avatarUrl}
              size="xl"
              onImageError={refetchOnImageError(meQuery)}
            />
            <div className="grid min-w-0 flex-1 gap-0.5">
              <p className="truncate font-semibold">{user.fullName}</p>
              <p className="truncate text-sm text-muted-foreground">{user.email}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              ref={input}
              type="file"
              accept={acceptOf('avatar')}
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
              disabled={busy}
              onChange={(event) => {
                void onPick(event.target.files?.[0])
                // Picking the same file again must fire again.
                event.target.value = ''
              }}
            />
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => {
                reset()
                input.current?.click()
              }}
            >
              <ImageUpIcon aria-hidden="true" />
              {hasPhoto ? t('account.photo.change') : t('account.photo.add')}
            </Button>
            {hasPhoto && (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive"
                disabled={busy}
                onClick={() => setConfirmRemove(true)}
              >
                <Trash2Icon aria-hidden="true" />
                {t('account.photo.remove')}
              </Button>
            )}
          </div>
          {state.status === 'uploading' && (
            <UploadProgress
              progress={state.progress}
              label={t('account.photo.uploading')}
              cancelLabel={t('account.photo.cancel')}
              onCancel={cancel}
            />
          )}
          <p className={cn('text-sm text-muted-foreground', message && 'sr-only')}>
            {t('account.photo.hint', { size: formatMegabytes(rule.maxBytes) })}
          </p>
          {message && (
            <p
              role="alert"
              className="flex items-start gap-1.5 text-sm font-medium text-destructive"
            >
              <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{message}</span>
            </p>
          )}
        </CardContent>
      </Card>
      <ConfirmSheet
        open={confirmRemove}
        onOpenChange={setConfirmRemove}
        title={t('account.photo.removeTitle')}
        description={t('account.photo.removeDescription')}
        confirmLabel={t('account.photo.remove')}
        destructive
        onConfirm={() => void onRemove()}
      />
    </section>
  )
}
