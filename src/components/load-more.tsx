import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface LoadMoreProps {
  hasNextPage: boolean
  isFetchingNextPage: boolean
  fetchNextPage: () => unknown
  /** Load the next page by itself when the button scrolls into view (infinite scroll). */
  auto?: boolean
  className?: string
}

/**
 * The end of a cursor-paginated list: "Muat lebih banyak", which also loads by itself when it
 * scrolls into view (`auto`), so the list scrolls on without a tap. The button stays for keyboard
 * and screen-reader users.
 */
export function LoadMore({
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
  auto = true,
  className,
}: LoadMoreProps) {
  const { t } = useTranslation()
  const ref = useRef<HTMLButtonElement>(null)
  const fetchRef = useRef(fetchNextPage)
  fetchRef.current = fetchNextPage

  useEffect(() => {
    const element = ref.current
    if (!auto || !hasNextPage || isFetchingNextPage || !element) return
    if (typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void fetchRef.current()
      },
      { rootMargin: '200px' },
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [auto, hasNextPage, isFetchingNextPage])

  if (!hasNextPage) return null
  return (
    <Button
      ref={ref}
      type="button"
      variant="outline"
      className={cn('justify-self-center', className)}
      disabled={isFetchingNextPage}
      onClick={() => void fetchNextPage()}
    >
      {isFetchingNextPage ? t('states.loading') : t('actions.loadMore')}
    </Button>
  )
}
