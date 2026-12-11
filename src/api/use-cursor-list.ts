import { infiniteQueryOptions, type QueryKey, useInfiniteQuery } from '@tanstack/react-query'

interface CursorPage<T> {
  data: T[]
  nextCursor: string | null
}

interface CursorListOptions<T> {
  /** The generated query key of the list (with its filters). `'infinite'` is appended. */
  queryKey: QueryKey
  /** One page, from the generated fetch function: `(cursor, signal) => listX({ ...filters, cursor }, { signal })`. */
  fetchPage: (cursor: string | undefined, signal: AbortSignal) => Promise<CursorPage<T>>
  enabled?: boolean
}

/**
 * A cursor-paginated list (`?cursor=` and `nextCursor`, see api-conventions.md) as an infinite
 * query, with the pages flattened into `items`. Invalidating the generated key's first element (the
 * URL) refreshes it.
 */
export function useCursorList<T>({ queryKey, fetchPage, enabled }: CursorListOptions<T>) {
  const query = useInfiniteQuery({ ...cursorListOptions({ queryKey, fetchPage }), enabled })
  const items = query.data?.pages.flatMap((page) => page.data)
  return { ...query, items }
}

/**
 * The infinite query behind `useCursorList`, for a route loader to prefetch the first page with
 * the same key (OPS-08): `queryClient.prefetchInfiniteQuery(cursorListOptions(...))`.
 */
export function cursorListOptions<T>({
  queryKey,
  fetchPage,
}: Pick<CursorListOptions<T>, 'queryKey' | 'fetchPage'>) {
  return infiniteQueryOptions({
    queryKey: [...queryKey, 'infinite'],
    queryFn: ({ pageParam, signal }) => fetchPage(pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last: CursorPage<T>) => last.nextCursor ?? undefined,
  })
}
