import { Link } from '@tanstack/react-router'
import { ShieldCheckIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'

interface PrivacyLinkProps {
  /** Opens the page in a new tab, so a flow in progress (the location notice) is kept. */
  newTab?: boolean
  className?: string
}

/**
 * The link to "Kebijakan privasi" (OPS-05), from the public pages' footer and the location notice.
 * Its own small file, so those pages do not load the privacy page itself.
 */
export function PrivacyLink({ newTab = false, className }: PrivacyLinkProps) {
  const { t } = useTranslation()
  const classes = cn(
    'inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-medium text-primary underline-offset-4 hover:underline lg:min-h-9',
    className,
  )
  const content = (
    <>
      <ShieldCheckIcon className="size-4 shrink-0" aria-hidden="true" />
      {t('privacyNotice.title')}
    </>
  )
  // A new tab is a full page load: a plain link, with no router state to carry.
  if (newTab) {
    return (
      <a href="/privacy" target="_blank" rel="noopener" className={classes}>
        {content}
      </a>
    )
  }
  return (
    <Link to="/privacy" className={classes}>
      {content}
    </Link>
  )
}
