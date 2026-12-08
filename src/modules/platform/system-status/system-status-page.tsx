import {
  ActivityIcon,
  CircleAlertIcon,
  CircleCheckIcon,
  CircleXIcon,
  CpuIcon,
  DatabaseIcon,
  HardDriveIcon,
  MailIcon,
  RefreshCwIcon,
  ServerIcon,
} from 'lucide-react'
import { type ReactNode, useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useGetSystemStatus } from '@/api/generated/endpoints/group/group'
import type {
  SystemCheckStatus,
  SystemOverallStatus,
  SystemStatus,
  SystemStatusQueuesItem,
  SystemStatusScheduledJobsItem,
  SystemWorkerStatus,
} from '@/api/generated/model'
import { List, ListItem } from '@/components/list'
import { PageHeader } from '@/components/page-header'
import { QueryStates } from '@/components/query-states'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { type Status, StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatLocale } from '@/lib/format'
import { mediaQueries } from '@/lib/media'
import { APP_RELEASE } from '@/lib/monitoring'
import { useMediaQuery } from '@/lib/use-media-query'
import { cn } from '@/lib/utils'
import { pageHelp } from '@/modules/help/content/page-help'
import { jobLabel, queueLabel } from './labels'

/** How often the page asks again while it is visible (OPS-04). */
export const SYSTEM_STATUS_REFRESH_MS = 30_000

const overallStatus: Record<SystemOverallStatus, Status> = {
  ok: 'success',
  degraded: 'warning',
  down: 'danger',
}
const overallIcon = { ok: CircleCheckIcon, degraded: CircleAlertIcon, down: CircleXIcon } as const
const checkStatus: Record<SystemCheckStatus, Status> = {
  up: 'success',
  down: 'danger',
  not_configured: 'neutral',
}
const workerStatus: Record<SystemWorkerStatus, Status> = {
  up: 'success',
  late: 'warning',
  down: 'danger',
}

/** Re-renders every few seconds, so "Diperiksa 12 detik lalu" stays true. */
function useNow(intervalMs = 5_000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(timer)
  }, [intervalMs])
  return now
}

function useFormatters() {
  const { i18n } = useTranslation()
  const locale = formatLocale(i18n.resolvedLanguage ?? 'id')
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
  return {
    /** "03.00 WIB" today, "2 Des, 03.00 WIB" on another day: the viewer's timezone, with its zone. */
    time: (iso: string, now: number) => {
      const date = new Date(iso)
      const sameDay = new Date(now).toDateString() === date.toDateString()
      return new Intl.DateTimeFormat(locale, {
        ...(sameDay ? {} : { day: 'numeric', month: 'short' }),
        hour: '2-digit',
        minute: '2-digit',
        timeZoneName: 'short',
      }).format(date)
    },
    ago: (iso: string, now: number) => {
      const seconds = Math.round((new Date(iso).getTime() - now) / 1000)
      if (Math.abs(seconds) < 60) return relative.format(seconds, 'second')
      const minutes = Math.round(seconds / 60)
      if (Math.abs(minutes) < 60) return relative.format(minutes, 'minute')
      return relative.format(Math.round(minutes / 60), 'hour')
    },
    duration: (ms: number) => {
      const unit = (value: number, name: 'second' | 'minute' | 'hour') =>
        new Intl.NumberFormat(locale, { style: 'unit', unit: name, unitDisplay: 'narrow' }).format(
          value,
        )
      if (ms < 60_000) return unit(Math.max(0, Math.round(ms / 1000)), 'second')
      if (ms < 3_600_000) return unit(Math.round(ms / 60_000), 'minute')
      return unit(Math.round(ms / 3_600_000), 'hour')
    },
  }
}

/**
 * "Status sistem" (OPS-04): whether the database, Redis, storage, email and the worker are
 * healthy, how full each queue is, and when each scheduled job last ran. Read-only; it refreshes
 * every 30 seconds while visible and on "Periksa lagi".
 */
export function SystemStatusPage() {
  const { t } = useTranslation('platform')
  const status = useGetSystemStatus({
    query: {
      refetchInterval: SYSTEM_STATUS_REFRESH_MS,
      refetchIntervalInBackground: false,
      retry: false,
    },
  })
  return (
    <>
      <PageHeader
        title={t('system.title')}
        description={t('system.description')}
        help={pageHelp.groupOperations}
        actions={
          status.data ? (
            <Button
              type="button"
              variant="outline"
              disabled={status.isFetching}
              onClick={() => void status.refetch()}
            >
              <RefreshCwIcon
                className={cn(status.isFetching && 'animate-spin')}
                aria-hidden="true"
              />
              {status.isFetching ? t('system.checking') : t('system.checkAgain')}
            </Button>
          ) : undefined
        }
      />
      <QueryStates query={status} loading={<StatusSkeleton />}>
        {status.data && <StatusContent status={status.data} />}
      </QueryStates>
    </>
  )
}

function StatusSkeleton() {
  return (
    <div className="grid gap-4 lg:grid-cols-2" aria-busy="true">
      <Skeleton className="h-28 rounded-xl lg:col-span-2" />
      <Skeleton className="h-64 rounded-xl" />
      <Skeleton className="h-64 rounded-xl" />
      <Skeleton className="h-64 rounded-xl lg:col-span-2" />
    </div>
  )
}

function StatusContent({ status }: { status: SystemStatus }) {
  return (
    <div className="grid gap-4">
      <OverallCard status={status} />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="grid gap-4">
          <ServicesCard status={status} />
          <WorkerCard status={status} />
          <VersionsCard status={status} />
        </div>
        <div className="min-w-0">
          <QueuesCard queues={status.queues} />
        </div>
      </div>
      {/* Full width: a half column wrapped every job name, schedule and last run. */}
      <div className="min-w-0">
        <JobsCard jobs={status.scheduledJobs} />
      </div>
    </div>
  )
}

function OverallCard({ status }: { status: SystemStatus }) {
  const { t } = useTranslation('platform')
  const format = useFormatters()
  const now = useNow()
  const Icon = overallIcon[status.overall]
  return (
    <Card>
      <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Icon
            className={cn(
              'size-8 shrink-0',
              status.overall === 'ok' && 'text-success',
              status.overall === 'degraded' && 'text-warning',
              status.overall === 'down' && 'text-destructive',
            )}
            aria-hidden="true"
          />
          <div className="min-w-0 space-y-1">
            <p className="text-lg font-semibold text-pretty" role="status">
              {t(`system.overall.${status.overall}`)}
            </p>
            <p className="text-sm text-muted-foreground">
              {t('system.checkedAgo', { time: format.ago(status.checkedAt, now) })}
            </p>
          </div>
        </div>
        <StatusBadge status={overallStatus[status.overall]} icon={Icon}>
          {t(`system.overallBadge.${status.overall}`)}
        </StatusBadge>
      </CardContent>
    </Card>
  )
}

function SectionCard({ title, children }: { title: string; children: ReactNode }) {
  const headingId = useId()
  return (
    <Card role="region" aria-labelledby={headingId} className="min-w-0">
      <CardHeader>
        <CardTitle id={headingId} className="text-base">
          <h2>{title}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

function Row({
  icon,
  title,
  detail,
  trailing,
}: {
  icon: ReactNode
  title: string
  detail?: string
  trailing: ReactNode
}) {
  return (
    <li className="flex min-h-14 items-center gap-3 py-2">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground [&_svg]:size-4">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{title}</p>
        {detail && <p className="text-xs break-words text-muted-foreground">{detail}</p>}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">{trailing}</div>
    </li>
  )
}

function CheckBadge({ check }: { check: { status: SystemCheckStatus; latencyMs: number | null } }) {
  const { t } = useTranslation('platform')
  return (
    <>
      <StatusBadge status={checkStatus[check.status]}>
        {t(`system.check.${check.status}`)}
      </StatusBadge>
      {check.latencyMs !== null && check.status === 'up' && (
        <span className="text-xs text-muted-foreground tabular-nums">
          {t('system.latency', { ms: check.latencyMs })}
        </span>
      )}
    </>
  )
}

function ServicesCard({ status }: { status: SystemStatus }) {
  const { t } = useTranslation('platform')
  const format = useFormatters()
  const now = useNow()
  const { database, redis, storage, smtp } = status.dependencies
  const unknown = t('system.unknown')
  return (
    <SectionCard title={t('system.services.title')}>
      <ul className="divide-y">
        <Row
          icon={<DatabaseIcon />}
          title={t('system.services.database')}
          detail={
            database.serverVersion || database.migration
              ? t('system.databaseDetail', {
                  version: database.serverVersion ?? unknown,
                  migration: database.migration ?? unknown,
                })
              : undefined
          }
          trailing={<CheckBadge check={database} />}
        />
        <Row
          icon={<ServerIcon />}
          title={t('system.services.redis')}
          detail={
            redis.serverVersion
              ? t('system.redisDetail', {
                  version: redis.serverVersion,
                  memory: redis.usedMemoryMb?.toFixed(1) ?? unknown,
                })
              : undefined
          }
          trailing={<CheckBadge check={redis} />}
        />
        <Row
          icon={<HardDriveIcon />}
          title={t('system.services.storage')}
          trailing={<CheckBadge check={storage} />}
        />
        <Row
          icon={<MailIcon />}
          title={t('system.services.smtp')}
          detail={
            smtp.checkedAt
              ? t('system.smtpCheckedAt', { time: format.ago(smtp.checkedAt, now) })
              : undefined
          }
          trailing={<CheckBadge check={smtp} />}
        />
      </ul>
    </SectionCard>
  )
}

function WorkerCard({ status }: { status: SystemStatus }) {
  const { t } = useTranslation('platform')
  const format = useFormatters()
  const now = useNow()
  const { worker } = status
  const newest = worker.instances
    .map((instance) => instance.lastHeartbeatAt)
    .sort()
    .at(-1)
  return (
    <SectionCard title={t('system.worker.title')}>
      <div className="grid gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={workerStatus[worker.status]}>
            {t(`system.worker.${worker.status}`)}
          </StatusBadge>
          {newest && (
            <span className="text-sm text-muted-foreground">
              {t('system.worker.lastHeartbeat', { time: format.ago(newest, now) })}
            </span>
          )}
        </div>
        {worker.instances.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('system.worker.noInstances')}</p>
        ) : (
          <ul className="divide-y">
            {worker.instances.map((instance) => (
              <Row
                key={instance.id}
                icon={<CpuIcon />}
                title={instance.id}
                detail={t('system.worker.instance', {
                  version: instance.release ?? instance.version,
                  time: format.time(instance.startedAt, now),
                })}
                trailing={null}
              />
            ))}
          </ul>
        )}
      </div>
    </SectionCard>
  )
}

function QueueFailures({
  queue,
  onOpenChange,
}: {
  queue: SystemStatusQueuesItem | undefined
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation('platform')
  const format = useFormatters()
  const now = useNow()
  return (
    <ResponsiveDialog
      open={queue !== undefined}
      onOpenChange={onOpenChange}
      title={t('system.queues.failuresTitle', {
        queue: queue ? queueLabel(t, queue.name) : '',
      })}
      description={t('system.queues.failuresDescription')}
    >
      {queue && queue.recentFailures.length === 0 && (
        <p className="text-sm text-muted-foreground">{t('system.queues.noFailures')}</p>
      )}
      {queue && queue.recentFailures.length > 0 && (
        <ul className="grid gap-3">
          {queue.recentFailures.map((failure) => (
            <li
              key={`${failure.job}:${failure.failedAt}`}
              className="grid gap-1 rounded-lg border p-3"
            >
              <p className="text-sm font-medium break-words">{failure.job}</p>
              <p className="text-xs text-muted-foreground">
                {t('system.queues.failure', {
                  time: format.time(failure.failedAt, now),
                  attempts: failure.attempts,
                })}
              </p>
              <code className="block font-mono text-xs break-words">{failure.reason}</code>
            </li>
          ))}
        </ul>
      )}
    </ResponsiveDialog>
  )
}

function QueuesCard({ queues }: { queues: readonly SystemStatusQueuesItem[] }) {
  const { t } = useTranslation('platform')
  const format = useFormatters()
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const [openQueue, setOpenQueue] = useState<string>()
  const selected = queues.find((queue) => queue.name === openQueue)
  const label = (name: string) => queueLabel(t, name)
  const failedBadge = (queue: SystemStatusQueuesItem) =>
    queue.failed > 0 ? (
      <StatusBadge status="danger">{queue.failed}</StatusBadge>
    ) : (
      <span className="tabular-nums">0</span>
    )

  return (
    <SectionCard title={t('system.queues.title')}>
      {isDesktop ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('system.queues.columns.queue')}</TableHead>
              <TableHead className="text-right">{t('system.queues.columns.waiting')}</TableHead>
              <TableHead className="text-right">{t('system.queues.columns.active')}</TableHead>
              <TableHead className="text-right">{t('system.queues.columns.delayed')}</TableHead>
              <TableHead className="text-right">{t('system.queues.columns.failed')}</TableHead>
              <TableHead className="text-right">{t('system.queues.columns.oldest')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {queues.map((queue) => (
              <TableRow key={queue.name}>
                <TableCell>
                  <button
                    type="button"
                    className="text-left font-medium underline-offset-4 hover:underline"
                    onClick={() => setOpenQueue(queue.name)}
                  >
                    {label(queue.name)}
                  </button>
                  <code className="block font-mono text-xs text-muted-foreground">
                    {queue.name}
                  </code>
                </TableCell>
                <TableCell className="text-right tabular-nums">{queue.waiting}</TableCell>
                <TableCell className="text-right tabular-nums">{queue.active}</TableCell>
                <TableCell className="text-right tabular-nums">{queue.delayed}</TableCell>
                <TableCell className="text-right">{failedBadge(queue)}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {queue.oldestWaitingSeconds === null
                    ? '–'
                    : format.duration(queue.oldestWaitingSeconds * 1000)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <List className="-mx-2 border-0 bg-transparent">
          {queues.map((queue) => (
            <ListItem
              key={queue.name}
              title={label(queue.name)}
              description={t('system.queues.counts', {
                waiting: queue.waiting,
                active: queue.active,
                delayed: queue.delayed,
                failed: queue.failed,
              })}
              wrapDescription
              meta={<code className="font-mono text-xs text-muted-foreground">{queue.name}</code>}
              trailing={
                queue.failed > 0 ? (
                  <StatusBadge status="danger">{queue.failed}</StatusBadge>
                ) : undefined
              }
              onClick={() => setOpenQueue(queue.name)}
            />
          ))}
        </List>
      )}
      <QueueFailures queue={selected} onOpenChange={(open) => !open && setOpenQueue(undefined)} />
    </SectionCard>
  )
}

function JobsCard({ jobs }: { jobs: readonly SystemStatusScheduledJobsItem[] }) {
  const { t } = useTranslation('platform')
  const format = useFormatters()
  const now = useNow()
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const label = (job: SystemStatusScheduledJobsItem) => jobLabel(t, job.id)
  const lastText = (job: SystemStatusScheduledJobsItem) => {
    if (!job.lastRun) return t('system.jobs.never')
    const result = t(`system.jobs.result.${job.lastRun.status}`)
    const time = format.time(job.lastRun.startedAt, now)
    return job.lastRun.durationMs === null
      ? t('system.jobs.last', { time, result })
      : t('system.jobs.lastDuration', {
          time,
          result,
          duration: format.duration(job.lastRun.durationMs),
        })
  }
  const nextText = (job: SystemStatusScheduledJobsItem) =>
    job.nextRunAt ? t('system.jobs.next', { time: format.time(job.nextRunAt, now) }) : undefined
  const stateBadge = (job: SystemStatusScheduledJobsItem) =>
    job.overdue ? (
      <StatusBadge status="warning">{t('system.jobs.overdue')}</StatusBadge>
    ) : job.lastRun?.status === 'failed' ? (
      <StatusBadge status="danger">{t('system.jobs.result.failed')}</StatusBadge>
    ) : (
      <StatusBadge status="success" icon={ActivityIcon}>
        {t('system.jobs.onTime')}
      </StatusBadge>
    )

  return (
    <SectionCard title={t('system.jobs.title')}>
      {isDesktop ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('system.jobs.columns.job')}</TableHead>
              <TableHead>{t('system.jobs.columns.last')}</TableHead>
              <TableHead>{t('system.jobs.columns.next')}</TableHead>
              <TableHead>{t('system.jobs.columns.state')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {jobs.map((job) => (
              <TableRow key={job.id}>
                <TableCell className="whitespace-normal">
                  <span className="font-medium">{label(job)}</span>
                  <code className="block font-mono text-xs break-all text-muted-foreground">
                    {job.id} · {job.schedule.pattern}
                  </code>
                </TableCell>
                <TableCell className="whitespace-normal">{lastText(job)}</TableCell>
                <TableCell className="whitespace-normal">{nextText(job) ?? '–'}</TableCell>
                <TableCell>{stateBadge(job)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <ul className="divide-y">
          {jobs.map((job) => (
            <li key={job.id} className="grid gap-1 py-3">
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 text-sm font-medium text-pretty">{label(job)}</p>
                {stateBadge(job)}
              </div>
              <code className="block font-mono text-xs break-all text-muted-foreground">
                {job.id}
              </code>
              <p className="text-sm text-muted-foreground">{lastText(job)}</p>
              {nextText(job) && <p className="text-sm text-muted-foreground">{nextText(job)}</p>}
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  )
}

function VersionsCard({ status }: { status: SystemStatus }) {
  const { t } = useTranslation('platform')
  const onOff = (value: boolean) => t(value ? 'system.versions.on' : 'system.versions.off')
  const workerRelease = status.worker.instances[0]?.release ?? status.worker.instances[0]?.version
  const { errorTracking } = status.integrations
  const rows: [string, string][] = [
    [t('system.versions.environment'), status.environment],
    [
      t('system.versions.api'),
      `${status.api.version} · ${status.api.release ?? t('system.versions.noRelease')} · ${t('system.versions.node', { version: status.api.node })}`,
    ],
    [t('system.versions.worker'), workerRelease ?? t('system.unknown')],
    [t('system.versions.web'), `${__APP_VERSION__} · ${APP_RELEASE}`],
    [
      t('system.versions.errorTracking'),
      t('system.versions.errorTrackingValue', {
        api: onOff(errorTracking.api),
        worker: onOff(errorTracking.worker),
        web: onOff(errorTracking.web),
      }),
    ],
    [t('system.versions.webPush'), onOff(status.integrations.webPush)],
    [t('system.versions.geocoder'), t(`system.versions.geocoders.${status.integrations.geocoder}`)],
    [t('system.versions.mfaEnforced'), onOff(status.integrations.mfaEnforced)],
  ]
  return (
    <SectionCard title={t('system.versions.title')}>
      <dl className="grid gap-3 text-sm">
        {rows.map(([term, value]) => (
          <div key={term} className="grid gap-0.5">
            <dt className="text-muted-foreground">{term}</dt>
            <dd className="font-medium break-words">{value}</dd>
          </div>
        ))}
      </dl>
    </SectionCard>
  )
}
