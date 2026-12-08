import { createContext, useContext } from 'react'
import type { FeedbackCategory } from '@/api/generated/model'
import type { HelpArticleId } from '../content/types'

export type { FeedbackCategory }

/** What "Kirim masukan" opens with (OPS-06). Everything else is captured when it is sent. */
export interface FeedbackRequest {
  category?: FeedbackCategory
  /** From an error state: the API's request ID of the failed call. */
  requestId?: string
  /** From an error state: the browser error event ID (OPS-04). */
  errorEventId?: string
  /** From "Apakah ini membantu?": the article it is about. */
  articleId?: HelpArticleId
}

export const FeedbackContext = createContext<((request?: FeedbackRequest) => void) | null>(null)

/**
 * Opens the feedback form, mounted once in the root layout. `available` is false outside it (for
 * example in a component test), so callers can hide their entry.
 */
export function useFeedback(): { open: (request?: FeedbackRequest) => void; available: boolean } {
  const open = useContext(FeedbackContext)
  return { open: open ?? (() => undefined), available: open !== null }
}
