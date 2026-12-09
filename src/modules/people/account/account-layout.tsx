import { Link, Outlet } from '@tanstack/react-router'
import { ArrowLeftIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { accountSections } from './account-sections'

/**
 * The account area's frame (PPL-05): on desktop a section menu on the left and the page on the
 * right; below 1024 px each section is a full-screen page, reached from the hub (`/account`), with
 * a way back to it.
 */
export function AccountLayout() {
  const { t } = useTranslation()
  return (
    <div className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:items-start lg:gap-10">
      <nav
        aria-label={t('accountArea.sections')}
        className="hidden lg:sticky lg:top-(--sticky-top) lg:block"
      >
        <p className="mb-3 px-3 text-sm font-semibold text-muted-foreground">
          {t('accountArea.title')}
        </p>
        <ul className="grid gap-1">
          {accountSections.map((section) => (
            <li key={section.id}>
              <Link
                to={section.to}
                activeOptions={{ exact: section.exact }}
                className="flex h-10 items-center gap-3 rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors not-data-[status=active]:hover:bg-accent not-data-[status=active]:hover:text-accent-foreground data-[status=active]:bg-primary/10 data-[status=active]:text-primary"
              >
                <section.icon className="size-5 shrink-0" aria-hidden="true" />
                <span className="truncate">{t(`accountArea.items.${section.id}`)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="min-w-0">
        <Outlet />
      </div>
    </div>
  )
}

/** The way back to the account hub from a section page, below 1024 px (the menu is there above). */
export function AccountBackLink() {
  const { t } = useTranslation()
  return (
    <Button variant="ghost" className="-ml-3 mb-2 text-muted-foreground lg:hidden" asChild>
      <Link to="/account">
        <ArrowLeftIcon aria-hidden="true" />
        {t('accountArea.title')}
      </Link>
    </Button>
  )
}
