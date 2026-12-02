import { type QueryKey, useQuery } from '@tanstack/react-query'
import { ArrowLeftIcon, ArrowRightIcon, UserSearchIcon, XIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { AuditLogEntry } from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { EmptyState } from '@/components/empty-state'
import { QueryStates } from '@/components/query-states'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { formatLocale } from '@/lib/format'
import { cn } from '@/lib/utils'
import {
  auditActionIcon,
  auditActionStatus,
  auditActorName,
  auditLabel,
  auditSummary,
} from './audit-labels'
import { viewerTimeZone } from './audit-range'

const REDACTED = '[redacted]'

export interface AuditEntrySource {
  key: (id: string) => QueryKey
  fetch: (id: string, signal: AbortSignal) => Promise<AuditLogEntry>
}

interface AuditEntryDetailProps {
  source: AuditEntrySource
  entryId: string
  /** The entry as the list already has it, shown while the full entry loads. */
  initial?: AuditLogEntry
  /** `page`: full screen with a back button (mobile, tablet). `panel`: beside the table (desktop). */
  variant: 'page' | 'panel'
  /** Show the company (group viewer). */
  showCompany: boolean
  onClose: () => void
  onFilterActor?: (actorId: string) => void
}

/** One audit entry (PLT-01): the summary, then a readable before-and-after diff. */
export function AuditEntryDetail({
  source,
  entryId,
  initial,
  variant,
  showCompany,
  onClose,
  onFilterActor,
}: AuditEntryDetailProps) {
  const { t } = useTranslation('platform')
  const entry = useQuery({
    queryKey: source.key(entryId),
    queryFn: ({ signal }) => source.fetch(entryId, signal),
    placeholderData: initial,
  })
  const notFound = isApiProblem(entry.error) && entry.error.status === 404

  return (
    <section aria-labelledby="audit-entry-title" className="grid min-w-0 gap-4">
      <div className="flex items-center justify-between gap-2">
        {variant === 'page' ? (
          <Button
            type="button"
            variant="ghost"
            className="-ml-3 text-muted-foreground"
            onClick={onClose}
          >
            <ArrowLeftIcon aria-hidden="true" />
            {t('audit.detail.back')}
          </Button>
        ) : (
          <span />
        )}
        {variant === 'panel' && (
          <Button type="button" variant="ghost" size="icon" onClick={onClose}>
            <XIcon />
            <span className="sr-only">{t('audit.detail.close')}</span>
          </Button>
        )}
      </div>
      <h2 id="audit-entry-title" className="text-xl font-semibold tracking-tight">
        {t('audit.detail.title')}
      </h2>
      {notFound ? (
        <EmptyState title={t('audit.detail.notFound')} />
      ) : (
        <QueryStates query={entry} loading={<Skeleton className="h-80 w-full rounded-xl" />}>
          {entry.data && (
            <EntryBody entry={entry.data} showCompany={showCompany} onFilterActor={onFilterActor} />
          )}
        </QueryStates>
      )}
    </section>
  )
}

function Row({
  label,
  children,
  className,
}: {
  label: string
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cn('grid min-w-0 gap-0.5', className)}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm break-words">{children}</dd>
    </div>
  )
}

function EntryBody({
  entry,
  showCompany,
  onFilterActor,
}: {
  entry: AuditLogEntry
  showCompany: boolean
  onFilterActor?: (actorId: string) => void
}) {
  const { t, i18n } = useTranslation('platform')
  const locale = formatLocale(i18n.resolvedLanguage ?? 'id')
  const zone = viewerTimeZone(locale)
  const Icon = auditActionIcon(entry.action)
  const time = new Intl.DateTimeFormat(locale, {
    dateStyle: 'full',
    timeStyle: 'medium',
  }).format(new Date(entry.occurredAt))
  const empty = t('audit.detail.empty')

  return (
    <div className="grid min-w-0 gap-4">
      <Card>
        <CardContent className="grid gap-4">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <Icon className="size-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 space-y-1">
              <p className="font-medium text-pretty">{auditSummary(t, entry)}</p>
              <StatusBadge status={auditActionStatus(entry.action)}>
                {auditLabel(t, 'action', entry.action)}
              </StatusBadge>
            </div>
          </div>
          <dl className="grid items-start gap-3 sm:grid-cols-2">
            <Row label={t('audit.detail.actor')}>
              {auditActorName(t, entry)}
              {entry.actor && (
                <span className="block text-muted-foreground">{entry.actor.email}</span>
              )}
            </Row>
            <Row label={t('audit.detail.time')}>
              <span className="tabular-nums">
                {time} {zone.short}
              </span>
              <span className="block text-muted-foreground">
                {t('audit.detail.timeZone', { zone: zone.name })}
              </span>
            </Row>
            {showCompany && (
              <Row label={t('audit.detail.company')}>
                {entry.company
                  ? `${entry.company.code} · ${entry.company.displayName}`
                  : t('audit.groupLevel')}
              </Row>
            )}
            <Row label={t('audit.detail.entity')}>
              {auditLabel(t, 'entityLabel', entry.entityType)}
              {entry.entityId && (
                <span className="block font-mono text-xs break-all text-muted-foreground">
                  {entry.entityId}
                </span>
              )}
            </Row>
            <Row label={t('audit.detail.ip')}>
              <span className="font-mono">{entry.ip ?? empty}</span>
            </Row>
            <Row label={t('audit.detail.requestId')}>
              <span className="font-mono text-xs break-all">{entry.requestId ?? empty}</span>
            </Row>
            <Row label={t('audit.detail.userAgent')} className="sm:col-span-2">
              <span className="text-muted-foreground">{entry.userAgent ?? empty}</span>
            </Row>
          </dl>
          {entry.actor && onFilterActor && (
            <Button
              type="button"
              variant="outline"
              className="w-full sm:w-fit"
              onClick={() => entry.actor && onFilterActor(entry.actor.id)}
            >
              <UserSearchIcon aria-hidden="true" />
              {t('audit.detail.filterActor')}
            </Button>
          )}
        </CardContent>
      </Card>
      <ChangeList entry={entry} />
      {entry.metadata && Object.keys(entry.metadata).length > 0 && (
        <section aria-labelledby="audit-entry-metadata" className="grid gap-2">
          <h3 id="audit-entry-metadata" className="text-base font-semibold">
            {t('audit.detail.metadata')}
          </h3>
          <Card size="sm">
            <CardContent>
              <dl className="grid gap-3">
                {Object.entries(entry.metadata).map(([key, value]) => (
                  <Row key={key} label={auditLabel(t, 'field', key)}>
                    <Value value={value} />
                  </Row>
                ))}
              </dl>
            </CardContent>
          </Card>
        </section>
      )}
    </div>
  )
}

interface FieldChange {
  from: unknown
  to: unknown
}

function isFieldChange(value: unknown): value is FieldChange {
  return typeof value === 'object' && value !== null && 'from' in value && 'to' in value
}

/** Updates store `{ field: { from, to } }`; creates store the created values. */
function ChangeList({ entry }: { entry: AuditLogEntry }) {
  const { t } = useTranslation('platform')
  const changes = entry.changes ? Object.entries(entry.changes) : []
  const isDiff = changes.length > 0 && changes.every(([, value]) => isFieldChange(value))

  return (
    <section aria-labelledby="audit-entry-changes" className="grid gap-2">
      <h3 id="audit-entry-changes" className="text-base font-semibold">
        {isDiff || changes.length === 0
          ? t('audit.detail.changes')
          : t('audit.detail.createdValues')}
      </h3>
      {changes.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('audit.detail.noChanges')}</p>
      ) : (
        <ul className="divide-y overflow-hidden rounded-xl border bg-card">
          {changes.map(([field, value]) => (
            <li key={field} className="grid gap-1.5 px-4 py-3">
              <p className="text-sm font-medium">{auditLabel(t, 'field', field)}</p>
              {isDiff && isFieldChange(value) ? (
                <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
                  <span className="sr-only">{t('audit.detail.before')}:</span>
                  <span className="min-w-0 rounded-md bg-destructive/12 px-2 py-0.5 break-words text-destructive line-through decoration-1">
                    <Value value={value.from} />
                  </span>
                  <ArrowRightIcon
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <span className="sr-only">{t('audit.detail.after')}:</span>
                  <span className="min-w-0 rounded-md bg-success/12 px-2 py-0.5 break-words text-success">
                    <Value value={value.to} />
                  </span>
                </div>
              ) : (
                <p className="text-sm break-words">
                  <Value value={value} />
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** A stored value, readable: empty, hidden (redacted), text, or JSON for objects. */
function Value({ value }: { value: unknown }) {
  const { t } = useTranslation('platform')
  if (value === null || value === undefined || value === '') return <>{t('audit.detail.empty')}</>
  if (value === REDACTED) return <em>{t('audit.detail.redacted')}</em>
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return <>{String(value)}</>
  }
  return <code className="font-mono text-xs break-all">{JSON.stringify(value)}</code>
}
