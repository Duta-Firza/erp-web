import { createFileRoute } from '@tanstack/react-router'
import { MyLeavePage } from '@/modules/leave/my/my-leave-page'

/** "Cuti · Saya" (LEV-06): balances, upcoming leave, requests and the other types. */
export const Route = createFileRoute('/_app/$company/leave/_tabs/')({
  component: MyLeavePage,
})
