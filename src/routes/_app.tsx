import { createFileRoute, Outlet } from '@tanstack/react-router'
import { AppShell } from '@/components/shell/app-shell'

/**
 * Pathless layout for the signed-in app. Seams: the auth guard (IAM-01) goes in `beforeLoad` here,
 * and the tenant context (ORG-03) moves these routes under `$company`.
 */
export const Route = createFileRoute('/_app')({
  component: () => (
    <AppShell>
      <Outlet />
    </AppShell>
  ),
})
