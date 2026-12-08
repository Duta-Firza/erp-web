import { createFileRoute } from '@tanstack/react-router'
import { MyFeedbackPage } from '@/modules/help/feedback/my-feedback-page'

export const Route = createFileRoute('/help/feedback')({
  component: MyFeedbackPage,
})
