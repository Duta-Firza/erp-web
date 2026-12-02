import { createFileRoute } from '@tanstack/react-router'
import { ActivatePage } from '@/modules/iam/activate-page'

/** Public, opened from the invitation email `/activate#token=…` (IAM-03). */
export const Route = createFileRoute('/activate')({
  component: ActivatePage,
})
