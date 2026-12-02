/** Data loaded less than this long ago is not refetched for a broken image (it is not expiry). */
const MIN_AGE_MS = 30_000

interface RefetchableQuery {
  /** When the query last loaded its data (TanStack Query's `dataUpdatedAt`). */
  dataUpdatedAt: number
  refetch: () => unknown
}

/**
 * The `onImageError` of an image whose presigned URL (PLT-02) came with a query: the URL expires
 * after five minutes, so a broken image refetches the query for a fresh URL. A URL that breaks
 * right after loading is not an expiry (for example storage is down), so it is not refetched and
 * cannot cause a loop; the image falls back to its initials.
 */
export function refetchOnImageError(query: RefetchableQuery, now: () => number = Date.now) {
  return () => {
    if (now() - query.dataUpdatedAt >= MIN_AGE_MS) void query.refetch()
  }
}
