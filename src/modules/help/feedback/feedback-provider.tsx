import { lazy, type ReactNode, Suspense, useCallback, useState } from 'react'
import { useMeQuery } from '@/modules/iam/session'
import { FeedbackContext, type FeedbackRequest } from './use-feedback'

const FeedbackSheet = lazy(() => import('./feedback-sheet'))

/**
 * Mounts "Kirim masukan" once, in the root layout (OPS-06): `useFeedback().open(...)` opens it
 * from Bantuan, the user menu, an article, or "Laporkan masalah" on an error. The form and its
 * strings load on first use. Without a session there is no form (the API needs one).
 */
export function FeedbackProvider({ children }: { children: ReactNode }) {
  const signedIn = Boolean(useMeQuery().data)
  const [request, setRequest] = useState<FeedbackRequest>()
  const [open, setOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const openForm = useCallback((next: FeedbackRequest = {}) => {
    setRequest(next)
    setMounted(true)
    setOpen(true)
  }, [])

  return (
    <FeedbackContext.Provider value={signedIn ? openForm : null}>
      {children}
      {mounted && signedIn && (
        <Suspense fallback={null}>
          <FeedbackSheet
            // A new request starts a fresh form.
            key={JSON.stringify(request)}
            request={request ?? {}}
            open={open}
            onOpenChange={setOpen}
          />
        </Suspense>
      )}
    </FeedbackContext.Provider>
  )
}
