import { CopyIcon, DownloadIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { saveBlob } from '@/lib/download'

interface RecoveryCodeListProps {
  codes: readonly string[]
  /** The first line of the downloaded file, for example "Kode pemulihan BILO untuk a@b.test". */
  fileHeading: string
  fileName?: string
}

/**
 * Recovery codes shown once (OPS-05): ten codes in two columns, with "Salin" and "Unduh (.txt)".
 * The codes live in memory only; the file is built in the browser and never sent anywhere.
 */
export function RecoveryCodeList({
  codes,
  fileHeading,
  fileName = 'recovery-codes.txt',
}: RecoveryCodeListProps) {
  const { t } = useTranslation()
  const text = `${fileHeading}\n\n${codes.join('\n')}\n`

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(codes.join('\n'))
      toast.success(t('recoveryCodes.copied'))
    } catch {
      toast.error(t('recoveryCodes.copyFailed'))
    }
  }

  return (
    <div className="grid gap-3">
      <ol
        aria-label={t('recoveryCodes.label')}
        className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl border bg-muted/50 p-4 font-mono text-sm tabular-nums sm:text-base"
      >
        {codes.map((code) => (
          <li key={code} className="text-center tracking-wider select-all">
            {code}
          </li>
        ))}
      </ol>
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" onClick={() => void copy()}>
          <CopyIcon aria-hidden="true" />
          {t('recoveryCodes.copy')}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => saveBlob(new Blob([text], { type: 'text/plain;charset=utf-8' }), fileName)}
        >
          <DownloadIcon aria-hidden="true" />
          {t('recoveryCodes.download')}
        </Button>
      </div>
    </div>
  )
}
