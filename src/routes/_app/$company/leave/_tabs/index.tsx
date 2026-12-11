import { createFileRoute } from '@tanstack/react-router'
import { settleWithin } from '@/lib/settle-within'
import { MyLeavePage } from '@/modules/leave/my/my-leave-page'
import { prefetchMyLeave } from '@/modules/leave/my/my-leave-queries'

/** "Cuti · Saya" (LEV-06): balances, upcoming leave, requests and the other types. */
export const Route = createFileRoute('/_app/$company/leave/_tabs/')({
  // The page's requests start with its code; it waits, at most a second, for the balances that
  // decide its layout (OPS-08).
  loader: ({ context, params }) =>
    settleWithin(prefetchMyLeave(context.queryClient, context.me, params.company)),
  component: MyLeavePage,
})
