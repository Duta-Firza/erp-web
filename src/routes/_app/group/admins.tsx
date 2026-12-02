import { createFileRoute } from '@tanstack/react-router'
import { GroupAdminsPage } from '@/modules/iam/group-admins-page'

export const Route = createFileRoute('/_app/group/admins')({
  component: GroupAdminsPage,
})
