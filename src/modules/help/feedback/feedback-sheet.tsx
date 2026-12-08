import { useQueryClient } from '@tanstack/react-query'
import { useRouterState } from '@tanstack/react-router'
import { ShieldAlertIcon, WifiOffIcon } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  getListMyFeedbackQueryKey,
  useCreateFeedback,
} from '@/api/generated/endpoints/feedback/feedback'
import type { FeedbackCategory } from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { useActiveCompany } from '@/app/navigation'
import { ErrorState } from '@/components/error-state'
import { SegmentedControl } from '@/components/segmented-control'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { currentLanguage } from '@/i18n'
import { useLazyNamespace } from '@/i18n/lazy-namespaces'
import { formatLocale } from '@/lib/format'
import { APP_RELEASE, lastErrorEventId } from '@/lib/monitoring'
import { useOnlineStatus } from '@/lib/use-online-status'
import { cn } from '@/lib/utils'
import { isStandalone } from '@/modules/platform/notifications/push-device'
import { articleKey } from '../article-view'
import { buildFeedbackContext, MESSAGE_MAX, MESSAGE_MIN, messageProblem } from './feedback-context'
import { type Screenshot, ScreenshotField } from './screenshot-field'
import type { FeedbackRequest } from './use-feedback'

interface FeedbackSheetProps {
  request: FeedbackRequest
  open: boolean
  onOpenChange: (open: boolean) => void
}

/**
 * "Kirim masukan" (OPS-06): a bottom sheet on phones and a dialog from 768 px, with the category,
 * the message (10–2,000 characters) with its counter, an optional screenshot, what is sent along,
 * and the privacy hint. Offline, "Kirim" is disabled: feedback is not queued.
 */
export default function FeedbackSheet({ request, open, onOpenChange }: FeedbackSheetProps) {
  const { t } = useTranslation()
  const { state, retry } = useLazyNamespace('help')
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined} className="md:max-w-xl">
        {state === 'ready' ? (
          <FeedbackForm request={request} onDone={() => onOpenChange(false)} />
        ) : (
          <>
            <DialogTitle className="sr-only">{t('feedback.send')}</DialogTitle>
            {state === 'failed' ? (
              <ErrorState compact onRetry={retry} />
            ) : (
              <div className="grid gap-3" aria-busy="true">
                <Skeleton className="h-7 w-1/2" />
                <Skeleton className="h-24 w-full" />
              </div>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function FeedbackForm({ request, onDone }: { request: FeedbackRequest; onDone: () => void }) {
  const { t, i18n } = useTranslation('help')
  const { t: tc } = useTranslation()
  const queryClient = useQueryClient()
  const online = useOnlineStatus()
  const pathname = useRouterState({ select: (routerState) => routerState.location.pathname })
  const company = useActiveCompany()
  const create = useCreateFeedback()
  const messageId = useId()
  const counterId = useId()
  const [category, setCategory] = useState<FeedbackCategory>(request.category ?? 'bug')
  const [message, setMessage] = useState(() =>
    request.articleId
      ? `${t('feedback.aboutArticle', { title: t(articleKey(request.articleId, 'title')) })}\n`
      : '',
  )
  const [screenshot, setScreenshot] = useState<Screenshot | null>(null)
  const [submitted, setSubmitted] = useState(false)
  const [screenshotError, setScreenshotError] = useState<string>()
  const [formError, setFormError] = useState<string>()

  const problem = messageProblem(message)
  const length = message.trim().length
  const errorEventId = request.errorEventId ?? (request.requestId ? lastErrorEventId() : undefined)
  const context = buildFeedbackContext({
    pathname,
    companyId: company?.id,
    viewport: { width: window.innerWidth, height: window.innerHeight },
    standalone: isStandalone(),
    language: currentLanguage(),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    online,
    appVersion: __APP_VERSION__,
    appRelease: APP_RELEASE,
    requestId: request.requestId,
    errorEventId,
  })

  const retryWhen = (seconds: number | undefined) => {
    if (!seconds) return t('feedback.rateLimitedSoon')
    const relative = new Intl.RelativeTimeFormat(formatLocale(i18n.resolvedLanguage ?? 'id'), {
      numeric: 'auto',
    })
    const when =
      seconds < 3600
        ? relative.format(Math.max(1, Math.ceil(seconds / 60)), 'minute')
        : relative.format(Math.ceil(seconds / 3600), 'hour')
    return t('feedback.rateLimited', { when })
  }

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setSubmitted(true)
    setFormError(undefined)
    setScreenshotError(undefined)
    if (problem || !online) return
    try {
      await create.mutateAsync({
        data: {
          category,
          message: message.trim(),
          ...(screenshot && { attachmentFileId: screenshot.id }),
          context,
        },
      })
    } catch (error) {
      if (isApiProblem(error) && error.code === 'RATE_LIMITED') {
        setFormError(retryWhen(error.retryAfterSeconds))
      } else if (isApiProblem(error) && error.code === 'FEEDBACK_ATTACHMENT_INVALID') {
        setScreenshotError(problemMessage(tc, error))
      } else {
        setFormError(problemMessage(tc, error))
      }
      return
    }
    void queryClient.invalidateQueries({ queryKey: [getListMyFeedbackQueryKey()[0]] })
    toast.success(t('feedback.sent'))
    onDone()
  }

  const messageError =
    submitted && problem
      ? t(`feedback.message.${problem}`, { min: MESSAGE_MIN, max: MESSAGE_MAX })
      : undefined

  return (
    <form className="grid gap-5" onSubmit={onSubmit} noValidate>
      <DialogHeader>
        <DialogTitle>{t('feedback.title')}</DialogTitle>
        <DialogDescription>{t('feedback.description')}</DialogDescription>
      </DialogHeader>
      <SegmentedControl
        label={t('feedback.category.label')}
        value={category}
        options={(['bug', 'suggestion', 'question'] as const).map((value) => ({
          value,
          label: t(`feedback.category.${value}`),
        }))}
        onValueChange={setCategory}
      />
      <div className="grid gap-2">
        <Label htmlFor={messageId}>{t('feedback.message.label')}</Label>
        <Textarea
          id={messageId}
          rows={5}
          value={message}
          placeholder={t('feedback.message.placeholder')}
          aria-invalid={messageError ? true : undefined}
          aria-describedby={counterId}
          onChange={(event) => setMessage(event.target.value)}
        />
        <div className="flex items-start justify-between gap-3 text-sm">
          {messageError ? (
            <p className="text-destructive" role="alert">
              {messageError}
            </p>
          ) : (
            <span />
          )}
          <p
            id={counterId}
            className={cn(
              'shrink-0 tabular-nums text-muted-foreground',
              length > MESSAGE_MAX && 'text-destructive',
            )}
          >
            {t('feedback.message.counter', { count: length, max: MESSAGE_MAX })}
          </p>
        </div>
      </div>
      <ScreenshotField
        value={screenshot}
        onChange={(next) => {
          setScreenshot(next)
          setScreenshotError(undefined)
        }}
        error={screenshotError}
        disabled={create.isPending}
      />
      <p className="flex items-start gap-2 rounded-lg bg-warning/8 p-3 text-sm text-pretty">
        <ShieldAlertIcon className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
        {t('feedback.privacy')}
      </p>
      <details className="rounded-lg border p-3 text-sm">
        <summary className="min-h-6 cursor-pointer font-medium">
          {t('feedback.context.title')}
        </summary>
        <div className="mt-2 grid gap-1 text-muted-foreground">
          <p>{t('feedback.context.description')}</p>
          <ul className="grid list-disc gap-0.5 pl-5">
            <li>{t('feedback.context.route', { route: context.route })}</li>
            <li>
              {t('feedback.context.app', {
                version: `${context.appVersion} (${context.appRelease ?? '–'})`,
              })}
            </li>
            <li>{t('feedback.context.device')}</li>
            <li>{t('feedback.context.viewport', context.viewport)}</li>
            <li>
              {t('feedback.context.displayMode', {
                mode: t(`feedback.context.${context.displayMode}`),
              })}
            </li>
            <li>
              {t('feedback.context.language', { language: tc(`language.${context.language}`) })}
            </li>
            <li>{t('feedback.context.timezone', { timezone: context.timezone })}</li>
            <li>{t('feedback.context.online')}</li>
            {company && <li>{t('feedback.context.company', { company: company.code })}</li>}
            {context.requestId && (
              <li>{t('feedback.context.requestId', { id: context.requestId })}</li>
            )}
            {context.errorEventId && (
              <li>{t('feedback.context.errorEventId', { id: context.errorEventId })}</li>
            )}
          </ul>
        </div>
      </details>
      {!online && (
        <p className="flex items-start gap-2 text-sm text-muted-foreground" role="status">
          <WifiOffIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t('feedback.offline')}
        </p>
      )}
      {formError && (
        <p className="text-sm text-destructive" role="alert">
          {formError}
        </p>
      )}
      <DialogFooter className="sticky bottom-0 -mx-4 bg-popover px-4 pt-2 md:static md:mx-0 md:px-0 md:pt-0">
        <Button type="submit" disabled={!online || create.isPending} className="w-full md:w-auto">
          {t('feedback.submit')}
        </Button>
      </DialogFooter>
    </form>
  )
}
