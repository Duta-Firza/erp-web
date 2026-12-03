import { createFileRoute } from '@tanstack/react-router'
import { MySessionsPage } from '@/modules/iam/sessions/my-sessions-page'

/** "Perangkat & sesi" (IAM-04): where the user is signed in, and signing other devices out. */
export const Route = createFileRoute('/_app/account/sessions')({
  component: MySessionsPage,
})
