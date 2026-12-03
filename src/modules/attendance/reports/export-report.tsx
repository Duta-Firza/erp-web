import { ChevronDownIcon, DownloadIcon, FileSpreadsheetIcon, FileTextIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { apiDownload } from '@/api/client'
import { getExportAttendanceReportUrl } from '@/api/generated/endpoints/attendance/attendance'
import type {
  AttendanceExportFormat,
  AttendanceReportView,
  ExportAttendanceReportParams,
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

interface ExportReportProps {
  view: AttendanceReportView
  /** The view's filters, without the format. */
  params: Omit<ExportAttendanceReportParams, 'format'>
  /** The period in words, for the sheet's description. */
  period: string
  /** A menu (desktop) or a button that opens a bottom sheet (phones and tablets). */
  menu: boolean
}

const formats = [
  { format: 'xlsx', icon: FileSpreadsheetIcon },
  { format: 'csv', icon: FileTextIcon },
] as const

/**
 * "Ekspor" (ATT-10): the current view and filters as XLSX or CSV, built by the API in the
 * downloader's language. Shown only with `attendance.report.export`.
 */
export function ExportReport({ view, params, period, menu }: ExportReportProps) {
  const { t, i18n } = useTranslation('attendance')
  const { t: tc } = useTranslation()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState<AttendanceExportFormat>()

  /** `EXPORT_TOO_LARGE` with the row count and the limit the API sends, in the UI's numbers. */
  const exportError = (error: unknown): string => {
    const rows = problemNumber(error, 'rowCount')
    const max = problemNumber(error, 'maxRows')
    if (!isApiProblem(error) || error.code !== 'EXPORT_TOO_LARGE' || rows === 0 || max === 0) {
      return problemMessage(tc, error)
    }
    const number = new Intl.NumberFormat(formatLocale(i18n.resolvedLanguage ?? 'id'))
    return t('reports.export.tooLarge', { rows: number.format(rows), max: number.format(max) })
  }

  const download = async (format: AttendanceExportFormat) => {
    setBusy(format)
    try {
      const { blob, fileName } = await apiDownload(
        getExportAttendanceReportUrl(view, { ...params, format }),
      )
      saveBlob(blob, fileName ?? `absensi-${view}.${format}`)
      toast.success(t('reports.export.done'))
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
            {busy ? t('reports.export.preparing') : t('reports.export.button')}
            <ChevronDownIcon aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          {formats.map(({ format, icon: Icon }) => (
            <DropdownMenuItem key={format} onSelect={() => void download(format)}>
              <Icon aria-hidden="true" />
              {t(`reports.export.${format}`)}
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
      title={t('reports.export.title')}
      description={t('reports.export.description', {
        view: t(`reports.views.${view}`),
        period,
      })}
      trigger={
        <Button type="button" variant="outline" className="max-sm:w-11 max-sm:px-0">
          <DownloadIcon aria-hidden="true" />
          {/* Icon only on phones, so the period keeps its room. */}
          <span className="max-sm:sr-only">{t('reports.export.button')}</span>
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
            {busy === format ? t('reports.export.preparing') : t(`reports.export.${format}`)}
          </Button>
        ))}
      </div>
    </ResponsiveDialog>
  )
}
