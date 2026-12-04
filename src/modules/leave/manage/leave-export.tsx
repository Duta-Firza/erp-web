import { ChevronDownIcon, DownloadIcon, FileSpreadsheetIcon, FileTextIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { apiDownload } from '@/api/client'
import { getExportLeaveReportUrl } from '@/api/generated/endpoints/leave/leave'
import type {
  ExportLeaveReportParams,
  LeaveExportFormat,
  LeaveReportView,
} from '@/api/generated/model'
import { isApiProblem, problemNumber } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { saveBlob } from '@/lib/download'
import { formatLocale } from '@/lib/format'

const formats = [
  { format: 'xlsx', icon: FileSpreadsheetIcon },
  { format: 'csv', icon: FileTextIcon },
] as const

interface LeaveExportProps {
  view: LeaveReportView
  /** The view's filters, without the format. */
  params: Omit<ExportLeaveReportParams, 'format'>
  /** A menu (desktop) or a button that opens a bottom sheet. */
  menu: boolean
}

/**
 * "Ekspor" (LEV-08): the current view and filters of "Kelola" as XLSX or CSV, built by the API
 * in the downloader's language and audited there. Shown only with `leave.report.export`.
 */
export function LeaveExport({ view, params, menu }: LeaveExportProps) {
  const { t, i18n } = useTranslation('leave')
  const { t: tc } = useTranslation()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState<LeaveExportFormat>()

  const exportError = (error: unknown): string => {
    const rows = problemNumber(error, 'rowCount')
    const max = problemNumber(error, 'maxRows')
    if (!isApiProblem(error) || error.code !== 'EXPORT_TOO_LARGE' || rows === 0 || max === 0) {
      return problemMessage(tc, error)
    }
    const number = new Intl.NumberFormat(formatLocale(i18n.resolvedLanguage ?? 'id'))
    return t('manage.export.tooLarge', { rows: number.format(rows), max: number.format(max) })
  }

  const download = async (format: LeaveExportFormat) => {
    setBusy(format)
    try {
      const { blob, fileName } = await apiDownload(
        getExportLeaveReportUrl(view, { ...params, format }),
      )
      saveBlob(blob, fileName ?? `cuti-${view}.${format}`)
      toast.success(t('manage.export.done'))
      setOpen(false)
    } catch (error) {
      toast.error(exportError(error))
    } finally {
      setBusy(undefined)
    }
  }

  if (menu) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="outline" disabled={busy !== undefined}>
            <DownloadIcon aria-hidden="true" />
            {busy ? t('manage.export.preparing') : t('manage.export.button')}
            <ChevronDownIcon aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          {formats.map(({ format, icon: Icon }) => (
            <DropdownMenuItem key={format} onSelect={() => void download(format)}>
              <Icon aria-hidden="true" />
              {t(`manage.export.${format}`)}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    )
  }
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={setOpen}
      title={t('manage.export.title', { view: t(`manage.views.${view}`) })}
      description={t('manage.export.description')}
      trigger={
        <Button type="button" variant="outline">
          <DownloadIcon aria-hidden="true" />
          {t('manage.export.button')}
        </Button>
      }
    >
      <div className="grid gap-2">
        {formats.map(({ format, icon: Icon }) => (
          <Button
            key={format}
            type="button"
            variant="outline"
            className="justify-start"
            disabled={busy !== undefined}
            onClick={() => void download(format)}
          >
            <Icon aria-hidden="true" />
            {busy === format ? t('manage.export.preparing') : t(`manage.export.${format}`)}
          </Button>
        ))}
      </div>
    </ResponsiveDialog>
  )
}
