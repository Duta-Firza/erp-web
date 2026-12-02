import { createFileRoute, redirect } from '@tanstack/react-router'
import { navItemsFor } from '@/app/navigation'

/** `/group` opens the first page of the group area the user may use. */
export const Route = createFileRoute('/_app/group/')({
  beforeLoad: ({ context }) => {
    const first = navItemsFor('group', context.me).find((item) => item.to.startsWith('/group/'))
    throw redirect({ to: first?.to ?? '/', replace: true })
  },
})
