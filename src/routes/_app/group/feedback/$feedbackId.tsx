import { createFileRoute } from '@tanstack/react-router'
import { loadNamespace } from '@/i18n'
import { FeedbackDetailPage } from '@/modules/platform/feedback/feedback-detail-page'

/** One feedback item (OPS-06): the message, the screenshot, the context, the status and note. */
export const Route = createFileRoute('/_app/group/feedback/$feedbackId')({
  loader: () => loadNamespace('help'),
  component: FeedbackDetailRoute,
})

function FeedbackDetailRoute() {
  const { feedbackId } = Route.useParams()
  return <FeedbackDetailPage feedbackId={feedbackId} />
}
