import { useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  CircleAlertIcon,
  CircleCheckIcon,
  DownloadIcon,
  FileUpIcon,
  LoaderCircleIcon,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { apiDownload } from '@/api/client'
import {
  cancelLeaveBalanceImport,
  confirmLeaveBalanceImport,
  getGetLeaveBalanceImportErrorReportUrl,
  getGetLeaveBalanceImportTemplateUrl,
  getListLeaveBalanceImportRowsQueryKey,
  listLeaveBalanceImportRows,
  startLeaveBalanceImport,
  useGetLeaveBalanceImport,
} from '@/api/generated/endpoints/leave/leave'
import type { LeaveBalanceImport, LeaveBalanceImportRow } from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { useCursorList } from '@/api/use-cursor-list'
import { useActiveCompany } from '@/app/navigation'
import { LoadMore } from '@/components/load-more'
import { PageHeader } from '@/components/page-header'
import { NoAccessState, QueryStates } from '@/components/query-states'
import { Steps } from '@/components/steps'
import { StickyActionBar } from '@/components/sticky-action-bar'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { saveBlob } from '@/lib/download'
import { useCan } from '@/modules/iam/permissions'
import {
  UploadProgress,
  useImageUploadErrorMessage,
} from '@/modules/platform/files/upload-progress'
import { acceptOf } from '@/modules/platform/files/upload-rules'
import { useFileUpload } from '@/modules/platform/files/use-file-upload'
import { invalidateLeave } from './adjust-sheet'
import { ManageBackLink } from './employee-leave-page'

const POLL_MS = 2000

interface OpeningImportPageProps {
  importId?: string
  onImportChange: (importId: string | undefined) => void
}

function useStepNames() {
  const { t } = useTranslation('leave')
  return [
    t('manage.import.steps.template'),
    t('manage.import.steps.upload'),
    t('manage.import.steps.check'),
    t('manage.import.steps.result'),
  ]
}

/**
 * "Impor saldo awal" (`/$company/leave/manage/opening-import`, LEV-08, `leave.balance.adjust`):
 * the PPL-04 steps for each employee's remaining leave as of the start date: the template, the
 * upload, the background check with the rows that have problems, the confirmation, the background
 * import and the result with an error report.
 */
export function OpeningImportPage({ importId, onImportChange }: OpeningImportPageProps) {
  const { t } = useTranslation('leave')
  const company = useActiveCompany()
  const can = useCan()
  if (!company || !can('leave.balance.adjust', company.id)) {
    return (
      <>
        <ManageBackLink />
        <PageHeader title={t('manage.import.title')} />
        <NoAccessState />
      </>
    )
  }
  return (
    <>
      <ManageBackLink />
      <PageHeader title={t('manage.import.title')} description={t('manage.import.description')} />
      {importId ? (
        <ImportRun key={importId} importId={importId} onRestart={() => onImportChange(undefined)} />
      ) : (
        <StartStep companyId={company.id} onStarted={onImportChange} />
      )}
    </>
  )
}

function StartStep({
  companyId,
  onStarted,
}: {
  companyId: string
  onStarted: (importId: string) => void
}) {
  const { t } = useTranslation('leave')
  const { t: tc } = useTranslation()
  const steps = useStepNames()
  const input = useRef<HTMLInputElement>(null)
  const { state, upload, cancel, reset } = useFileUpload({ purpose: 'import', companyId })
  const [starting, setStarting] = useState(false)
  const [message, setMessage] = useState<string>()
  const [downloading, setDownloading] = useState(false)
  const uploadError = useImageUploadErrorMessage('import')

  const download = async (format: 'xlsx' | 'csv') => {
    setDownloading(true)
    try {
      const { blob, fileName } = await apiDownload(getGetLeaveBalanceImportTemplateUrl({ format }))
      saveBlob(blob, fileName ?? `templat-saldo-awal.${format}`)
    } catch (error) {
      toast.error(problemMessage(tc, error))
    } finally {
      setDownloading(false)
    }
  }
  const onPick = async (file: File | undefined) => {
    if (!file) return
    setMessage(undefined)
    let uploaded: Awaited<ReturnType<typeof upload>>
    try {
      uploaded = await upload(file)
    } catch {
      return
    }
    if (!uploaded) return
    setStarting(true)
    try {
      const created = await startLeaveBalanceImport({ fileId: uploaded.id })
      onStarted(created.id)
    } catch (error) {
      setMessage(
        isApiProblem(error) && error.code === 'IMPORT_IN_PROGRESS'
          ? t('manage.import.inProgress')
          : problemMessage(tc, error),
      )
    } finally {
      setStarting(false)
    }
  }
  const busy = state.status === 'uploading' || starting

  return (
    <div className="grid max-w-2xl gap-4">
      <Steps label={t('manage.import.steps.label')} steps={steps} current={0} />
      <Card>
        <CardContent className="grid gap-3">
          <h2 className="text-base font-semibold">{t('manage.import.template')}</h2>
          <p className="text-sm text-muted-foreground">{t('manage.import.templateHint')}</p>
          <div className="grid gap-2 sm:flex sm:flex-wrap">
            {(['xlsx', 'csv'] as const).map((format) => (
              <Button
                key={format}
                type="button"
                variant="outline"
                disabled={downloading}
                onClick={() => void download(format)}
              >
                <DownloadIcon aria-hidden="true" />
                {t(`manage.export.${format}`)}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="grid gap-3">
          <h2 className="text-base font-semibold">{t('manage.import.file')}</h2>
          <input
            ref={input}
            type="file"
            accept={acceptOf('import')}
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            disabled={busy}
            onChange={(event) => {
              void onPick(event.target.files?.[0])
              event.target.value = ''
            }}
          />
          <Button
            type="button"
            className="w-full sm:w-fit"
            disabled={busy}
            onClick={() => {
              reset()
              input.current?.click()
            }}
          >
            <FileUpIcon aria-hidden="true" />
            {starting ? t('manage.import.uploading') : t('manage.import.choose')}
          </Button>
          {state.status === 'uploading' && (
            <UploadProgress
              progress={state.progress}
              label={t('manage.import.uploading')}
              cancelLabel={tc('actions.cancel')}
              onCancel={cancel}
            />
          )}
          {(message || state.status === 'failed') && (
            <p
              role="alert"
              className="flex items-start gap-1.5 text-sm font-medium text-destructive"
            >
              <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{message ?? (state.status === 'failed' ? uploadError(state.error) : '')}</span>
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function ImportRun({ importId, onRestart }: { importId: string; onRestart: () => void }) {
  const { t } = useTranslation('leave')
  const { t: tc } = useTranslation()
  const steps = useStepNames()
  const queryClient = useQueryClient()
  const company = useActiveCompany()
  const record = useGetLeaveBalanceImport(importId, {
    query: {
      refetchInterval: (query) => {
        const status = query.state.data?.status
        return status === 'validating' || status === 'importing' ? POLL_MS : false
      },
    },
  })
  const [busy, setBusy] = useState(false)
  const item = record.data
  const status = item?.status
  useEffect(() => {
    if (status === 'completed') void invalidateLeave(queryClient)
  }, [status, queryClient])
  const step = !item || status === 'validating' || status === 'validated' ? 2 : 3

  const act = async (action: () => Promise<LeaveBalanceImport>, done?: string) => {
    setBusy(true)
    try {
      queryClient.setQueryData(record.queryKey, await action())
      if (done) toast.success(done)
    } catch (error) {
      toast.error(problemMessage(tc, error))
    } finally {
      setBusy(false)
    }
  }
  const errorReport = async () => {
    try {
      const { blob, fileName } = await apiDownload(getGetLeaveBalanceImportErrorReportUrl(importId))
      saveBlob(blob, fileName ?? 'laporan-kesalahan-saldo-awal.csv')
    } catch (error) {
      toast.error(problemMessage(tc, error))
    }
  }

  return (
    <div className="grid max-w-3xl min-w-0 gap-4">
      <Steps label={t('manage.import.steps.label')} steps={steps} current={step} />
      <QueryStates query={record} loading={<Skeleton className="h-40 w-full rounded-xl" />}>
        {item &&
          (status === 'validating' || status === 'importing' ? (
            <p aria-live="polite" className="flex items-center gap-2 text-sm text-muted-foreground">
              <LoaderCircleIcon className="size-4 shrink-0 animate-spin" aria-hidden="true" />
              {t(status === 'importing' ? 'manage.import.importing' : 'manage.import.validating', {
                done: item.processedRows,
                total: status === 'importing' ? item.validRows : item.totalRows,
              })}
            </p>
          ) : status === 'validated' ? (
            <div className="grid gap-4">
              <p className="text-sm font-medium">
                {t('manage.import.summary', { valid: item.validRows, invalid: item.invalidRows })}
              </p>
              {item.invalidRows > 0 && <InvalidRows importId={importId} />}
              <StickyActionBar>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    void act(() => cancelLeaveBalanceImport(importId), t('manage.import.cancelled'))
                  }
                >
                  {t('manage.import.cancel')}
                </Button>
                <Button
                  type="button"
                  disabled={busy || item.validRows === 0}
                  onClick={() => void act(() => confirmLeaveBalanceImport(importId))}
                >
                  {t('manage.import.confirm', { count: item.validRows })}
                </Button>
              </StickyActionBar>
            </div>
          ) : status === 'completed' ? (
            <div className="grid gap-4">
              <p className="flex items-start gap-2 rounded-lg bg-success/12 px-3 py-2.5 text-sm font-medium text-success">
                <CircleCheckIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {t('manage.import.done', {
                  imported: item.importedRows,
                  skipped: item.skippedRows + item.invalidRows,
                })}
              </p>
              <div className="grid gap-2 sm:flex sm:flex-wrap">
                {item.skippedRows + item.invalidRows > 0 && (
                  <Button type="button" variant="outline" onClick={() => void errorReport()}>
                    <DownloadIcon aria-hidden="true" />
                    {t('manage.import.errorReport')}
                  </Button>
                )}
                <Button type="button" variant="outline" onClick={onRestart}>
                  {t('manage.import.again')}
                </Button>
                <Button asChild>
                  <Link
                    to="/$company/leave/manage"
                    params={{ company: company?.code.toLowerCase() ?? '' }}
                  >
                    {t('manage.bulk.toManage')}
                  </Link>
                </Button>
              </div>
            </div>
          ) : (
            <div className="grid gap-4">
              <p
                role="alert"
                className="flex items-start gap-2 rounded-lg bg-destructive/12 px-3 py-2.5 text-sm font-medium text-destructive"
              >
                <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {status === 'cancelled'
                  ? t('manage.import.cancelled')
                  : item.errorCode
                    ? t(`manage.import.errors.${item.errorCode}`)
                    : t('manage.import.failed')}
              </p>
              <Button
                type="button"
                variant="outline"
                className="sm:justify-self-start"
                onClick={onRestart}
              >
                {t('manage.import.again')}
              </Button>
            </div>
          ))}
      </QueryStates>
    </div>
  )
}

/** The rows with problems: the row number, its values and what is wrong with each column. */
function InvalidRows({ importId }: { importId: string }) {
  const { t } = useTranslation('leave')
  const params = { status: 'invalid' as const, limit: 50 }
  const list = useCursorList<LeaveBalanceImportRow>({
    queryKey: getListLeaveBalanceImportRowsQueryKey(importId, params),
    fetchPage: (cursor, signal) =>
      listLeaveBalanceImportRows(importId, { ...params, cursor }, { signal }),
  })
  return (
    <section aria-labelledby="import-invalid" className="grid gap-2">
      <h2 id="import-invalid" className="text-base font-semibold">
        {t('manage.import.rowsInvalid')}
      </h2>
      <QueryStates query={list} loading={<Skeleton className="h-24 w-full rounded-xl" />}>
        {list.items && (
          <>
            <ul className="divide-y overflow-hidden rounded-xl border bg-card">
              {list.items.map((row) => (
                <li key={row.id} className="grid gap-1 px-4 py-3 text-sm">
                  <p className="font-medium">
                    {t('manage.import.row', { row: row.rowNo })}
                    {row.values.nomor_pegawai && ` · ${row.values.nomor_pegawai}`}
                    {row.values.kode_cuti && ` · ${row.values.kode_cuti}`}
                  </p>
                  <ul className="grid gap-0.5 text-destructive">
                    {row.errors.map((error) => (
                      <li key={`${error.field}:${error.code}`}>
                        {t(`manage.import.columns.${error.field}`)}:{' '}
                        {t(`manage.import.rowErrors.${error.code}`)}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
            <LoadMore
              hasNextPage={list.hasNextPage}
              isFetchingNextPage={list.isFetchingNextPage}
              fetchNextPage={list.fetchNextPage}
            />
          </>
        )}
      </QueryStates>
    </section>
  )
}
