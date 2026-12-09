import { Link, useRouterState } from '@tanstack/react-router'
import {
  ArrowLeftIcon,
  Building2Icon,
  CircleHelpIcon,
  LogOutIcon,
  MessageSquarePlusIcon,
  MoonIcon,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { navAreaOf } from '@/app/navigation'
import { useTheme } from '@/app/theme'
import { Avatar } from '@/components/avatar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { refetchOnImageError } from '@/lib/presigned-image'
import { cn } from '@/lib/utils'
import { useFeedback } from '@/modules/help/feedback/use-feedback'
import { accountSections } from '@/modules/people/account/account-sections'
import { hasGroupArea } from './permissions'
import { useMeQuery } from './session'
import { SignOutConfirm } from './sign-out'

interface UserMenuProps {
  /** `sidebar`: bottom of the rail or sidebar (tablet, desktop). `topBar`: mobile top app bar. */
  variant?: 'sidebar' | 'topBar'
  /** Sidebar only: the full sidebar (name and email) rather than the rail (avatar only). */
  expanded?: boolean
}

/**
 * The signed-in user's menu: who is signed in, the way into or out of the group area, the account
 * pages (PPL-05: "Akun saya" and its sections), the "Mode gelap" switch, help, feedback and "Sign out"
 * with a confirmation. Renders nothing without a session (for example on the not-found page of a
 * visitor).
 */
export function UserMenu({ variant = 'sidebar', expanded = false }: UserMenuProps) {
  const { t } = useTranslation('iam')
  const { t: tc } = useTranslation()
  const meQuery = useMeQuery()
  const me = meQuery.data
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const [confirmOpen, setConfirmOpen] = useState(false)
  const feedback = useFeedback()
  const { resolvedTheme, setPreference } = useTheme()
  if (!me) return null
  const { fullName, email, avatarUrl } = me.user
  const inGroupArea = navAreaOf(pathname) === 'group'
  const compact = variant === 'topBar' || !expanded

  return (
    <>
      {/* Not modal: the confirmation dialog opens from a menu item without fighting over focus. */}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            className={cn(
              compact
                ? 'size-11 rounded-full p-0 lg:size-10'
                : 'h-auto min-h-11 w-full justify-start gap-3 px-2 py-1.5 lg:min-h-10',
              variant === 'topBar' && '-mr-2',
            )}
          >
            <Avatar
              name={fullName}
              src={avatarUrl}
              size="sm"
              decorative
              onImageError={refetchOnImageError(meQuery)}
            />
            {compact ? (
              // A visible label would not fit; the initials are decorative.
              <span className="sr-only">{t('account.menu')}</span>
            ) : (
              <span className="min-w-0 flex-1 text-left">
                <span className="block truncate text-sm font-medium">{fullName}</span>
                <span className="block truncate text-xs font-normal text-muted-foreground">
                  {email}
                </span>
              </span>
            )}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          side={variant === 'topBar' ? 'bottom' : 'top'}
          align={variant === 'topBar' ? 'end' : 'start'}
          className="w-64"
        >
          <DropdownMenuLabel className="grid gap-0.5 px-3 py-2 lg:px-2">
            <span className="truncate text-sm font-medium text-foreground">{fullName}</span>
            <span className="truncate text-xs font-normal text-muted-foreground">{email}</span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {inGroupArea ? (
            <DropdownMenuItem asChild>
              <Link to="/">
                <ArrowLeftIcon aria-hidden="true" />
                {tc('actions.backToApp')}
              </Link>
            </DropdownMenuItem>
          ) : (
            hasGroupArea(me) && (
              <DropdownMenuItem asChild>
                <Link to="/group">
                  <Building2Icon aria-hidden="true" />
                  {tc('nav.items.groupArea')}
                </Link>
              </DropdownMenuItem>
            )
          )}
          {accountSections.map((section) => (
            <DropdownMenuItem key={section.id} asChild>
              <Link to={section.to}>
                <section.icon aria-hidden="true" />
                {section.id === 'profile'
                  ? tc('accountArea.title')
                  : tc(`accountArea.items.${section.id}`)}
              </Link>
            </DropdownMenuItem>
          ))}
          {/* A quick switch (PPL-05, 2026-12-09): on saves "Gelap", off saves "Terang". "Akun saya"
              also offers "Sistem". The menu stays open so the change is visible. */}
          <DropdownMenuCheckboxItem
            className="pl-3 lg:pl-2"
            checked={resolvedTheme === 'dark'}
            onCheckedChange={(checked) => setPreference(checked ? 'dark' : 'light')}
            onSelect={(event) => event.preventDefault()}
          >
            <MoonIcon aria-hidden="true" />
            {tc('theme.darkMode')}
          </DropdownMenuCheckboxItem>
          <DropdownMenuItem asChild>
            <Link to="/help">
              <CircleHelpIcon aria-hidden="true" />
              {tc('nav.items.help')}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => feedback.open()}>
            <MessageSquarePlusIcon aria-hidden="true" />
            {tc('feedback.send')}
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={() => setConfirmOpen(true)}>
            <LogOutIcon aria-hidden="true" />
            {t('logout.action')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <SignOutConfirm open={confirmOpen} onOpenChange={setConfirmOpen} />
    </>
  )
}
