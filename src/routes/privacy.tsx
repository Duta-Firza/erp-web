import { createFileRoute } from '@tanstack/react-router'
import { PrivacyPage } from '@/modules/privacy/privacy-page'

/**
 * "Kebijakan privasi" (OPS-05): public, with or without a session, outside any company. `PRIVACY`
 * is a reserved company code (ORG-02), so no company can take this path.
 */
export const Route = createFileRoute('/privacy')({
  component: PrivacyPage,
})
