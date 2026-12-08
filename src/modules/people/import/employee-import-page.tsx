import { useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  ArrowLeftIcon,
  CircleAlertIcon,
  CircleCheckIcon,
  DownloadIcon,
  FileSpreadsheetIcon,
  FileUpIcon,
  XIcon,
} from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { apiDownload } from '@/api/client'
import {
  getGetEmployeeImportErrorReportUrl,
  getGetEmployeeImportQueryKey,
  getGetEmployeeImportTemplateUrl,
  getListEmployeeImportRowsQueryKey,
  listEmployeeImportRows,
  useCancelEmployeeImport,
  useConfirmEmployeeImport,
  useGetEmployeeImport,
  useStartEmployeeImport,
} from '@/api/generated/endpoints/employee-imports/employee-imports'
import { getListEmployeesQueryKey } from '@/api/generated/endpoints/employees/employees'
import type {
  EmployeeImport,
  EmployeeImportFormat,
  EmployeeImportRow,
  MeCompany,
} from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { useCursorList } from '@/api/use-cursor-list'
import { useActiveCompany } from '@/app/navigation'
import { BiloSuccess } from '@/components/bilo/bilo-success'
import { ConfirmSheet } from '@/components/confirm-sheet'
import { EmptyState } from '@/components/empty-state'
import { List } from '@/components/list'
import { PageHeader } from '@/components/page-header'
import { NoAccessState, QueryStates } from '@/components/query-states'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { StatusBadge } from '@/components/status-badge'
import { Steps } from '@/components/steps'
import { StickyActionBar } from '@/components/sticky-action-bar'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { saveBlob } from '@/lib/download'
import { mediaQueries } from '@/lib/media'
import { useMediaQuery } from '@/lib/use-media-query'
import { pageHelp } from '@/modules/help/content/page-help'
import { useCan } from '@/modules/iam/permissions'
import { UploadProgress } from '@/modules/platform/files/upload-progress'
import { acceptOf, formatMegabytes, uploadRules } from '@/modules/platform/files/upload-rules'
import { useFileUpload } from '@/modules/platform/files/use-file-upload'
import { useImportMessages } from './import-messages'

/** How often a running import is checked (PPL-04: about every 2 seconds). */
const POLL_MS = 2000
const ROWS_PAGE = 50

interface EmployeeImportPageProps {
  /** The import being reviewed or running (from the URL, so a reload resumes it). */
  importId?: string
  onImportChange: (importId: string | undefined) => void
}

/**
 * Bulk employee import (PPL-04): 1. download the template and upload a file; 2. review the rows the
 * API checked, with every problem; 3. confirm in a sheet (optionally inviting the new accounts);
 * 4. the result, with the error report to download. Nothing is saved before step 3.
 */
export function EmployeeImportPage({ importId, onImportChange }: EmployeeImportPageProps) {
  const { t } = useTranslation('people')
  const company = useActiveCompany()
  const can = useCan()
  if (!company || !can('people.employee.manage', company.id)) {
    return (
      <>
        <PageHeader help={pageHelp.peopleImport} title={t('import.title')} />
        <NoAccessState />
      </>
    )
  }
  const code = company.code.toLowerCase()
  return (
    <>
      <Button variant="ghost" className="-ml-3 mb-2 text-muted-foreground" asChild>
        <Link to="/$company/people" params={{ company: code }}>
          <ArrowLeftIcon aria-hidden="true" />
          {t('import.back')}
        </Link>
      </Button>
      <PageHeader
        help={pageHelp.peopleImport}
        title={t('import.title')}
        description={t('import.description')}
      />
      {importId ? (
        <ImportRun
          key={importId}
          importId={importId}
          code={code}
          onRestart={() => onImportChange(undefined)}
        />
      ) : (
        <>
          <Steps
            label={t('import.steps.label')}
            steps={[t('import.steps.upload'), t('import.steps.preview'), t('import.steps.result')]}
            current={0}
          />
          <StartStep company={company} onStarted={onImportChange} />
        </>
      )}
    </>
  )
}

/** Step 1: the template and the upload. */
function StartStep({
  company,
  onStarted,
}: {
  company: MeCompany
  onStarted: (importId: string) => void
}) {
  const { t } = useTranslation('people')
  const { t: tc } = useTranslation()
  const messages = useImportMessages()
  const input = useRef<HTMLInputElement>(null)
  const { state, upload, cancel, reset } = useFileUpload({
    purpose: 'import',
    companyId: company.id,
  })
  const start = useStartEmployeeImport()
  const [downloading, setDownloading] = useState<EmployeeImportFormat>()
  const [startError, setStartError] = useState<unknown>()
  const busy = state.status === 'uploading' || start.isPending

  const download = async (format: EmployeeImportFormat) => {
    setDownloading(format)
    try {
      const { blob, fileName } = await apiDownload(getGetEmployeeImportTemplateUrl({ format }))
      saveBlob(blob, fileName ?? `templat-impor-pegawai.${format}`)
    } catch (error) {
      toast.error(isApiProblem(error) ? problemMessage(tc, error) : t('import.template.failed'))
    } finally {
      setDownloading(undefined)
    }
  }

  const onPick = async (file: File | undefined) => {
    if (!file) return
    setStartError(undefined)
    let uploaded: Awaited<ReturnType<typeof upload>>
    try {
      uploaded = await upload(file)
    } catch {
      return // The message is in `state`, shown below.
    }
    if (!uploaded) return
    try {
      const created = await start.mutateAsync({ data: { fileId: uploaded.id } })
      onStarted(created.id)
    } catch (error) {
      setStartError(error)
    }
  }

  const failure = state.status === 'failed' ? state.error : startError
  const message = failure ? messages.startError(failure) : undefined

  return (
    <div className="mt-6 grid max-w-2xl gap-4">
      <Card>
        <CardContent className="grid gap-4">
          <div className="grid gap-1">
            <h2 className="text-base font-semibold">{t('import.template.title')}</h2>
            <p className="text-sm text-muted-foreground">{t('import.template.description')}</p>
          </div>
          <div className="grid gap-2 sm:flex sm:flex-wrap">
            {(['xlsx', 'csv'] as const).map((format) => (
              <Button
                key={format}
                type="button"
                variant="outline"
                disabled={downloading !== undefined}
                onClick={() => void download(format)}
              >
                <DownloadIcon aria-hidden="true" />
                {t(`import.template.${format}`)}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="grid gap-4">
          <div className="grid gap-1">
            <h2 className="text-base font-semibold">{t('import.upload.title')}</h2>
            <p className="text-sm text-muted-foreground">
              {t('import.upload.description', {
                size: formatMegabytes(uploadRules.import.maxBytes),
              })}
            </p>
          </div>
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
              // Picking the same file again must fire again.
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
            {t('import.upload.pick')}
          </Button>
          {state.status === 'uploading' && (
            <UploadProgress
              progress={state.progress}
              label={t('import.upload.uploading')}
              cancelLabel={t('import.upload.cancel')}
              onCancel={cancel}
            />
          )}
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
    </div>
  )
}

/** Steps 2 to 4 of one import: it is polled while the API validates or imports it. */
function ImportRun({
  importId,
  code,
  onRestart,
}: {
  importId: string
  code: string
  onRestart: () => void
}) {
  const { t } = useTranslation('people')
  const queryClient = useQueryClient()
  const record = useGetEmployeeImport(importId, {
    query: {
      refetchInterval: (query) => {
        const status = query.state.data?.status
        return status === 'validating' || status === 'importing' ? POLL_MS : false
      },
    },
  })
  const item = record.data
  const step = !item || item.status === 'validating' || item.status === 'validated' ? 1 : 2

  const status = item?.status
  useEffect(() => {
    // New employees: the list shows them next time.
    if (status === 'completed') {
      void queryClient.invalidateQueries({ queryKey: getListEmployeesQueryKey() })
    }
  }, [status, queryClient])

  return (
    <>
      <Steps
        label={t('import.steps.label')}
        steps={[t('import.steps.upload'), t('import.steps.preview'), t('import.steps.result')]}
        current={step}
      />
      <div className="mt-6">
        <QueryStates
          query={record}
          loading={<Skeleton className="h-40 w-full max-w-2xl rounded-xl" />}
        >
          {item &&
            (item.status === 'validating' || item.status === 'importing' ? (
              <Running item={item} />
            ) : item.status === 'validated' ? (
              <Preview item={item} onRestart={onRestart} />
            ) : item.status === 'completed' ? (
              <Result item={item} code={code} onRestart={onRestart} />
            ) : (
              <Stopped item={item} onRestart={onRestart} />
            ))}
        </QueryStates>
      </div>
    </>
  )
}

/** Validating or importing: the progress, polled. */
function Running({ item }: { item: EmployeeImport }) {
  const { t } = useTranslation('people')
  const total = item.status === 'importing' ? item.validRows : item.totalRows
  const percent = total > 0 ? Math.min(100, Math.round((item.processedRows / total) * 100)) : 0
  const label =
    total > 0
      ? t(item.status === 'importing' ? 'import.importing' : 'import.validating', {
          processed: item.processedRows,
          total,
        })
      : t('import.validatingStart')
  return (
    <Card className="max-w-2xl">
      <CardContent className="grid gap-3">
        <p className="text-sm font-medium" aria-live="polite">
          {label}
        </p>
        <div
          role="progressbar"
          aria-label={t('import.progress')}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="h-2 overflow-hidden rounded-full bg-muted"
        >
          <div
            className="h-full rounded-full bg-primary transition-[width] motion-reduce:transition-none"
            style={{ width: `${percent}%` }}
          />
        </div>
      </CardContent>
    </Card>
  )
}

/** The counts as chips: rows, ready, with problems, linked accounts. */
function Summary({ item }: { item: EmployeeImport }) {
  const { t } = useTranslation('people')
  return (
    <ul aria-label={t('import.rows')} className="flex flex-wrap gap-2">
      <li>
        <StatusBadge status="neutral" icon={FileSpreadsheetIcon}>
          {t('import.summary.total', { count: item.totalRows })}
        </StatusBadge>
      </li>
      <li>
        <StatusBadge status="success">
          {t('import.summary.valid', { count: item.validRows })}
        </StatusBadge>
      </li>
      <li>
        <StatusBadge status={item.invalidRows > 0 ? 'danger' : 'neutral'}>
          {t('import.summary.invalid', { count: item.invalidRows })}
        </StatusBadge>
      </li>
      {item.linkedRows > 0 && (
        <li>
          <StatusBadge status="info">
            {t('import.summary.linked', { count: item.linkedRows })}
          </StatusBadge>
        </li>
      )}
    </ul>
  )
}

/** Step 2: the rows the API checked, then confirm or cancel. */
function Preview({ item, onRestart }: { item: EmployeeImport; onRestart: () => void }) {
  const { t } = useTranslation('people')
  const { t: tc } = useTranslation()
  const queryClient = useQueryClient()
  const switchId = useId()
  const [onlyInvalid, setOnlyInvalid] = useState(item.invalidRows > 0)
  const [confirming, setConfirming] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [sendInvitations, setSendInvitations] = useState(true)
  const confirm = useConfirmEmployeeImport()
  const cancelImport = useCancelEmployeeImport()
  const canConfirm = item.validRows > 0

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: getGetEmployeeImportQueryKey(item.id) })

  const onConfirm = async () => {
    try {
      await confirm.mutateAsync({ id: item.id, data: { sendInvitations } })
      setConfirming(false)
    } catch (error) {
      toast.error(problemMessage(tc, error))
    }
    await refresh()
  }

  const onCancel = async () => {
    try {
      await cancelImport.mutateAsync({ id: item.id })
      toast.success(t('import.cancelled'))
      onRestart()
    } catch (error) {
      toast.error(problemMessage(tc, error))
      await refresh()
    }
  }

  const actions = (
    <>
      <Button
        type="button"
        variant="outline"
        disabled={cancelImport.isPending}
        onClick={() => setCancelling(true)}
      >
        <XIcon aria-hidden="true" />
        {t('import.cancel')}
      </Button>
      <Button type="button" disabled={!canConfirm} onClick={() => setConfirming(true)}>
        {t('import.confirm', { count: item.validRows })}
      </Button>
    </>
  )

  return (
    <div className="grid gap-4">
      <Summary item={item} />
      {!canConfirm && (
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t('import.confirmDisabled')}
        </p>
      )}
      <div className="flex min-h-11 items-center gap-3">
        <Switch id={switchId} checked={onlyInvalid} onCheckedChange={setOnlyInvalid} />
        <Label htmlFor={switchId}>{t('import.onlyInvalid')}</Label>
      </div>
      <Rows importId={item.id} status={onlyInvalid ? 'invalid' : undefined} />
      <StickyActionBar>{actions}</StickyActionBar>

      <ResponsiveDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t('import.confirmTitle', { count: item.validRows })}
        description={t('import.confirmDescription')}
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setConfirming(false)}>
              {tc('actions.cancel')}
            </Button>
            <Button type="button" disabled={confirm.isPending} onClick={() => void onConfirm()}>
              {t('import.confirm', { count: item.validRows })}
            </Button>
          </>
        }
      >
        <label className="flex min-h-11 cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            className="mt-1 size-5 shrink-0 accent-primary"
            checked={sendInvitations}
            onChange={(event) => setSendInvitations(event.target.checked)}
          />
          <span className="grid gap-1">
            <span className="text-sm font-medium">{t('import.sendInvitations')}</span>
            <span className="text-sm text-muted-foreground">{t('import.sendInvitationsHint')}</span>
          </span>
        </label>
      </ResponsiveDialog>
      <ConfirmSheet
        open={cancelling}
        onOpenChange={setCancelling}
        title={t('import.cancelTitle')}
        description={t('import.cancelDescription')}
        confirmLabel={t('import.cancel')}
        cancelLabel={t('import.keep')}
        destructive
        onConfirm={() => void onCancel()}
      />
    </div>
  )
}

/** The checked rows: cards on phones and tablets, a table on desktop. */
function Rows({ importId, status }: { importId: string; status?: 'invalid' }) {
  const { t } = useTranslation('people')
  const { t: tc } = useTranslation()
  const messages = useImportMessages()
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const params = { status, limit: ROWS_PAGE }
  const rows = useCursorList({
    queryKey: getListEmployeeImportRowsQueryKey(importId, params),
    fetchPage: (cursor, signal) =>
      listEmployeeImportRows(importId, { ...params, cursor }, { signal }),
  })
  const items = rows.items ?? []
  const name = (row: EmployeeImportRow) =>
    row.values.nama_lengkap ?? row.values.email ?? t('import.rowNo', { row: row.rowNo })

  return (
    <QueryStates
      query={rows}
      loading={
        <div className="grid gap-2" aria-busy="true">
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
        </div>
      }
    >
      {items.length === 0 ? (
        <EmptyState
          icon={status ? CircleCheckIcon : FileSpreadsheetIcon}
          title={status ? t('import.noInvalid') : t('import.noRows')}
        />
      ) : (
        <div className="grid gap-4">
          {isDesktop ? (
            <div className="overflow-hidden rounded-xl border bg-card">
              <Table className="table-fixed">
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-20 px-4">{t('import.columnsHeader.row')}</TableHead>
                    <TableHead>{t('import.columnsHeader.person')}</TableHead>
                    <TableHead className="w-28">{t('import.columnsHeader.number')}</TableHead>
                    <TableHead className="w-36">{t('import.columnsHeader.status')}</TableHead>
                    <TableHead className="px-4">{t('import.columnsHeader.problems')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((row) => (
                    <TableRow key={row.id} className="align-top">
                      <TableCell className="px-4 tabular-nums">{row.rowNo}</TableCell>
                      <TableCell>
                        <div className="grid min-w-0">
                          <span className="truncate font-medium">{name(row)}</span>
                          <span className="truncate text-xs text-muted-foreground">
                            {row.values.email ?? '—'}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="truncate tabular-nums">
                        {row.values.nomor_pegawai ?? '—'}
                      </TableCell>
                      <TableCell>
                        <RowBadges row={row} />
                      </TableCell>
                      <TableCell className="px-4 whitespace-normal">
                        <RowErrors row={row} messages={messages} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <List aria-label={t('import.rows')}>
              {items.map((row) => (
                <li key={row.id} className="grid gap-2 px-4 py-3">
                  <div className="flex min-w-0 items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{name(row)}</p>
                      <p className="truncate text-sm text-muted-foreground">
                        {[t('import.rowNo', { row: row.rowNo }), row.values.email]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <RowBadges row={row} />
                  </div>
                  <RowErrors row={row} messages={messages} />
                </li>
              ))}
            </List>
          )}
          {rows.hasNextPage && (
            <Button
              type="button"
              variant="outline"
              className="justify-self-center"
              disabled={rows.isFetchingNextPage}
              onClick={() => void rows.fetchNextPage()}
            >
              {tc('actions.loadMore')}
            </Button>
          )}
        </div>
      )}
    </QueryStates>
  )
}

function RowBadges({ row }: { row: EmployeeImportRow }) {
  const { t } = useTranslation('people')
  const status = {
    valid: { tone: 'success', label: t('import.rowValid') },
    invalid: { tone: 'danger', label: t('import.rowInvalid') },
    created: { tone: 'success', label: t('import.rowCreated') },
    skipped: { tone: 'warning', label: t('import.rowSkipped') },
  } as const
  const { tone, label } = status[row.status]
  return (
    <>
      <StatusBadge status={tone}>{label}</StatusBadge>
      {row.linkedAccount && <StatusBadge status="info">{t('import.rowLinked')}</StatusBadge>}
    </>
  )
}

function RowErrors({
  row,
  messages,
}: {
  row: EmployeeImportRow
  messages: ReturnType<typeof useImportMessages>
}) {
  if (row.errors.length === 0) return null
  return (
    <ul className="grid gap-1 text-sm text-destructive">
      {row.errors.map((error) => (
        <li key={`${error.field}-${error.code}`} className="flex items-start gap-1.5">
          <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{messages.rowError(error)}</span>
        </li>
      ))}
    </ul>
  )
}

/** Step 4: what was created and skipped, with the error report. */
function Result({
  item,
  code,
  onRestart,
}: {
  item: EmployeeImport
  code: string
  onRestart: () => void
}) {
  const { t } = useTranslation('people')
  const { t: tc } = useTranslation()
  const [downloading, setDownloading] = useState(false)
  const notImported = item.invalidRows + item.skippedRows

  const downloadReport = async () => {
    setDownloading(true)
    try {
      const { blob, fileName } = await apiDownload(getGetEmployeeImportErrorReportUrl(item.id))
      saveBlob(blob, fileName ?? 'laporan-kesalahan-impor.csv')
    } catch (error) {
      toast.error(problemMessage(tc, error))
    } finally {
      setDownloading(false)
    }
  }

  return (
    <Card className="max-w-2xl">
      <CardContent>
        {/* A result moment (BRD-01): BILO celebrates above what was created and skipped. */}
        <BiloSuccess
          className="px-0 py-2"
          title={t('import.resultTitle')}
          description={
            <div className="grid justify-items-center gap-1">
              <p className="text-base text-foreground">
                {t('import.resultCreated', { count: item.createdRows })}
              </p>
              {notImported > 0 && <p>{t('import.resultSkipped', { count: notImported })}</p>}
              {item.sendInvitations && item.invitedRows > 0 && (
                <p>{t('import.resultInvited', { count: item.invitedRows })}</p>
              )}
              {notImported > 0 && (
                <div className="mt-3 grid justify-items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={downloading}
                    onClick={() => void downloadReport()}
                  >
                    <DownloadIcon aria-hidden="true" />
                    {t('import.errorReport')}
                  </Button>
                  <p>{t('import.errorReportHint')}</p>
                </div>
              )}
            </div>
          }
          actions={
            <>
              <Button asChild>
                <Link to="/$company/people" params={{ company: code }}>
                  {t('import.toEmployees')}
                </Link>
              </Button>
              <Button type="button" variant="outline" onClick={onRestart}>
                {t('import.again')}
              </Button>
            </>
          }
        />
      </CardContent>
    </Card>
  )
}

/** A failed or cancelled import: why, and a way to start again. */
function Stopped({ item, onRestart }: { item: EmployeeImport; onRestart: () => void }) {
  const { t } = useTranslation('people')
  const messages = useImportMessages()
  const cancelled = item.status === 'cancelled'
  return (
    <Card className="max-w-2xl">
      <CardContent className="grid gap-4">
        <div className="flex items-start gap-3">
          <CircleAlertIcon
            className="mt-0.5 size-6 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          <div className="grid gap-1">
            <h2 className="text-lg font-semibold">
              {cancelled ? t('import.cancelled') : t('import.failedTitle')}
            </h2>
            {!cancelled && <p role="alert">{messages.fileError(item)}</p>}
          </div>
        </div>
        <Button type="button" className="w-full sm:w-fit" onClick={onRestart}>
          <FileUpIcon aria-hidden="true" />
          {t('import.again')}
        </Button>
      </CardContent>
    </Card>
  )
}
