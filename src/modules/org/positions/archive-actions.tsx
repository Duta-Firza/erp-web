import { ArchiveIcon, ArchiveRestoreIcon, TriangleAlertIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ConfirmSheet } from '@/components/confirm-sheet'
import { Button } from '@/components/ui/button'

interface ArchiveActionsProps {
  archived: boolean
  busy: boolean
  /** The confirmation title, for example "Arsipkan Manajer HR?". */
  confirmTitle: string
  confirmDescription: string
  onArchive: () => void
  onRestore: () => void
}

/** Archive (with a confirmation) or restore, for the footer of a master-data form. */
export function ArchiveActions({
  archived,
  busy,
  confirmTitle,
  confirmDescription,
  onArchive,
  onRestore,
}: ArchiveActionsProps) {
  const { t } = useTranslation('org')
  const [confirming, setConfirming] = useState(false)
  if (archived) {
    return (
      <Button
        type="button"
        variant="outline"
        className="md:mr-auto"
        disabled={busy}
        onClick={onRestore}
      >
        <ArchiveRestoreIcon aria-hidden="true" />
        {t('masterData.restore')}
      </Button>
    )
  }
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        className="text-destructive md:mr-auto"
        disabled={busy}
        onClick={() => setConfirming(true)}
      >
        <ArchiveIcon aria-hidden="true" />
        {t('masterData.archive')}
      </Button>
      <ConfirmSheet
        open={confirming}
        onOpenChange={setConfirming}
        title={confirmTitle}
        description={confirmDescription}
        confirmLabel={t('masterData.archive')}
        destructive
        onConfirm={onArchive}
      />
    </>
  )
}

/** Why an archive was refused (an in-use error with its count), shown inside the form. */
export function InUseNotice({ message }: { message: string | undefined }) {
  if (!message) return null
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-lg bg-warning/12 px-3 py-2.5 text-sm font-medium text-warning"
    >
      <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </div>
  )
}
