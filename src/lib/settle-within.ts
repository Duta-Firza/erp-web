/** How long a loader waits at most for a query that decides the first screen's layout (OPS-08). */
export const LAYOUT_QUERY_WAIT_MS = 1000

/**
 * Resolves when `promise` settles or after `ms`, whichever comes first, and never rejects. Route
 * loaders use it for the few small queries that decide the height of the first screen (OPS-08), so
 * the page renders once with its final layout instead of shifting when they land. A slow or failed
 * query only costs the wait: the page then renders as before and handles it itself.
 */
export function settleWithin(promise: Promise<unknown>, ms = LAYOUT_QUERY_WAIT_MS): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms)
    const done = () => {
      clearTimeout(timer)
      resolve()
    }
    promise.then(done, done)
  })
}
