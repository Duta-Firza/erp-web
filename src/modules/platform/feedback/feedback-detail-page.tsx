import { useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowLeftIcon, MailIcon } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  getGetFeedbackQueryKey,
  getGetFeedbackSummaryQueryKey,
  getListFeedbackQueryKey,
  useGetFeedback,
  useUpdateFeedback,
} from '@/api/generated/endpoints/group/group'
import type { FeedbackDetail, FeedbackStatus } from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { EmptyState } from '@/components/empty-state'
import { PageHeader } from '@/components/page-header'
import { QueryStates } from '@/components/query-states'
import { SegmentedControl } from '@/components/segmented-control'
import { StatusBadge } from '@/components/status-badge'
import { StickyActionBar } from '@/components/sticky-action-bar'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { useFormat } from '@/lib/format'
import { refetchOnImageError } from '@/lib/presigned-image'
import { feedbackStatusTone } from '@/modules/help/feedback/my-feedback-page'
import { useCan } from '@/modules/iam/permissions'

const NOTE_MAX = 2000
const statuses: readonly FeedbackStatus[] = ['new', 'in_review', 'done']

function BackToInbox() {
  const { t } = useTranslation('help')
  return (
    <Button asChild variant="ghost" className="-ml-3 mb-2 w-fit">
      <Link to="/group/feedback">
        <ArrowLeftIcon aria-hidden="true" />
        {t('inbox.back')}
      </Link>
    </Button>
  )
}

/**
 * One feedback item (`/group/feedback/$feedbackId`, OPS-06): the full message as plain text, the
 * screenshot (a presigned URL valid for 5 minutes, opened full size), the context, the reporter
 * with "Balas lewat email", and, with `platform.feedback.manage`, the status and the internal note.
 */
export function FeedbackDetailPage({ feedbackId }: { feedbackId: string }) {
  const { t } = useTranslation('help')
  const feedback = useGetFeedback(feedbackId, { query: { retry: false } })
  const notFound = isApiProblem(feedback.error) && feedback.error.status === 404
  return (
    <div className="mx-auto grid w-full max-w-3xl">
      <BackToInbox />
      {notFound ? (
        <>
          <PageHeader title={t('inbox.detail.title')} />
          <EmptyState
            illustration="search"
            illustrationSize="sm"
            title={t('search.emptyTitle')}
            description={t('inbox.detail.notFound')}
          />
        </>
      ) : (
        <QueryStates
          query={feedback}
          loading={
            <div className="grid gap-4" aria-busy="true">
              <Skeleton className="h-9 w-1/2" />
              <Skeleton className="h-32 rounded-xl" />
              <Skeleton className="h-48 rounded-xl" />
            </div>
          }
        >
          {feedback.data && <FeedbackDetailView item={feedback.data} query={feedback} />}
        </QueryStates>
      )}
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} className="grid gap-3 rounded-xl border bg-card p-4">
      <h2 id={headingId} className="text-base font-semibold">
        {title}
      </h2>
      {children}
    </section>
  )
}

function FeedbackDetailView({
  item,
  query,
}: {
  item: FeedbackDetail
  query: Parameters<typeof refetchOnImageError>[0]
}) {
  const { t } = useTranslation('help')
  const { t: tc } = useTranslation()
  const format = useFormat()
  const can = useCan()
  const canManage = can('platform.feedback.manage')
  const queryClient = useQueryClient()
  const update = useUpdateFeedback()
  const noteId = useId()
  const [status, setStatus] = useState<FeedbackStatus>(item.status)
  const [note, setNote] = useState(item.adminNote ?? '')
  const [error, setError] = useState<string>()
  const noteTooLong = note.trim().length > NOTE_MAX
  const changed = status !== item.status || note.trim() !== (item.adminNote ?? '')
  const { context } = item

  const onSave = async (event: FormEvent) => {
    event.preventDefault()
    setError(undefined)
    if (noteTooLong || !changed) return
    try {
      await update.mutateAsync({
        id: item.id,
        data: {
          ...(status !== item.status && { status }),
          ...(note.trim() !== (item.adminNote ?? '') && { adminNote: note.trim() || null }),
        },
      })
    } catch (failure) {
      setError(problemMessage(tc, failure))
      return
    }
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: getGetFeedbackQueryKey(item.id) }),
      queryClient.invalidateQueries({ queryKey: [getListFeedbackQueryKey()[0]] }),
      queryClient.invalidateQueries({ queryKey: getGetFeedbackSummaryQueryKey() }),
    ])
    toast.success(t('inbox.detail.saved'))
  }

  const contextRows: [string, string][] = [
    [t('inbox.context.route'), context.route],
    [
      t('inbox.context.app'),
      `${context.appVersion}${context.appRelease ? ` · ${context.appRelease}` : ''}`,
    ],
    [
      t('inbox.context.device'),
      [context.device.label, context.device.browser, context.device.os, context.device.kind]
        .filter(Boolean)
        .join(' · '),
    ],
    [t('inbox.context.viewport'), `${context.viewport.width} × ${context.viewport.height}`],
    [t('inbox.context.displayMode'), t(`feedback.context.${context.displayMode}`)],
    [t('inbox.context.language'), context.language],
    [t('inbox.context.timezone'), context.timezone],
    [
      t('inbox.context.online'),
      t(context.online ? 'inbox.context.onlineYes' : 'inbox.context.onlineNo'),
    ],
    ...(item.company
      ? [
          [t('inbox.context.company'), `${item.company.code} · ${item.company.displayName}`] as [
            string,
            string,
          ],
        ]
      : []),
    ...(context.requestId
      ? [[t('inbox.context.requestId'), context.requestId] as [string, string]]
      : []),
    ...(context.errorEventId
      ? [[t('inbox.context.errorEventId'), context.errorEventId] as [string, string]]
      : []),
  ]

  return (
    <form className="grid gap-4 pb-24 lg:pb-0" onSubmit={onSave} noValidate>
      <PageHeader
        title={t('inbox.detail.title')}
        description={t('inbox.detail.sentAt', { time: format.dateTime(item.createdAt) })}
        className="mb-0 md:mb-2"
      />
      <p className="flex flex-wrap gap-2">
        <StatusBadge status="neutral">{t(`feedback.category.${item.category}`)}</StatusBadge>
        <StatusBadge status={feedbackStatusTone[item.status]}>
          {t(`myFeedback.status.${item.status}`)}
        </StatusBadge>
      </p>
      <Section title={t('inbox.detail.message')}>
        {/* Plain text: line breaks kept, nothing turned into links. */}
        <p className="text-sm whitespace-pre-wrap break-words">{item.message}</p>
      </Section>
      {item.attachment && (
        <Section title={t('inbox.detail.screenshot')}>
          <a
            href={item.attachment.url}
            target="_blank"
            rel="noreferrer"
            className="block w-fit max-w-full overflow-hidden rounded-lg border"
          >
            <img
              src={item.attachment.url}
              alt={t('inbox.detail.openScreenshot')}
              className="max-h-80 w-auto max-w-full object-contain"
              onError={refetchOnImageError(query)}
            />
          </a>
        </Section>
      )}
      <Section title={t('inbox.detail.reporter')}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium">{item.reporter.fullName}</p>
            <p className="text-sm break-all text-muted-foreground">{item.reporter.email}</p>
          </div>
          <Button asChild variant="outline">
            <a href={`mailto:${item.reporter.email}`}>
              <MailIcon aria-hidden="true" />
              {t('inbox.detail.reply')}
            </a>
          </Button>
        </div>
      </Section>
      <Section title={t('inbox.detail.context')}>
        <dl className="grid gap-2 text-sm sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-x-4">
          {contextRows.map(([term, value]) => (
            <div key={term} className="contents">
              <dt className="text-muted-foreground">{term}</dt>
              <dd className="break-words">{value}</dd>
            </div>
          ))}
        </dl>
      </Section>
      {canManage ? (
        <Section title={t('inbox.detail.status')}>
          <SegmentedControl
            label={t('inbox.detail.status')}
            value={status}
            options={statuses.map((value) => ({ value, label: t(`myFeedback.status.${value}`) }))}
            onValueChange={setStatus}
          />
          <div className="grid gap-2">
            <Label htmlFor={noteId}>{t('inbox.detail.note')}</Label>
            <Textarea
              id={noteId}
              rows={4}
              value={note}
              aria-invalid={noteTooLong ? true : undefined}
              aria-describedby={`${noteId}-hint`}
              onChange={(event) => setNote(event.target.value)}
            />
            <p id={`${noteId}-hint`} className="text-sm text-muted-foreground">
              {noteTooLong ? (
                <span className="text-destructive">{t('inbox.detail.noteTooLong')}</span>
              ) : (
                t('inbox.detail.noteHint')
              )}
            </p>
          </div>
          {item.statusChangedAt && item.statusChangedBy && (
            <p className="text-xs text-muted-foreground">
              {t('inbox.detail.changed', {
                time: format.dateTime(item.statusChangedAt),
                name: item.statusChangedBy.fullName,
              })}
            </p>
          )}
          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
          <div className="hidden justify-end lg:flex">
            <Button type="submit" disabled={!changed || noteTooLong || update.isPending}>
              {t('inbox.detail.save')}
            </Button>
          </div>
        </Section>
      ) : (
        <p className="text-sm text-muted-foreground">{t('inbox.detail.readOnly')}</p>
      )}
      {canManage && (
        <StickyActionBar className="lg:hidden">
          <Button
            type="submit"
            className="w-full"
            disabled={!changed || noteTooLong || update.isPending}
          >
            {t('inbox.detail.save')}
          </Button>
        </StickyActionBar>
      )}
    </form>
  )
}
