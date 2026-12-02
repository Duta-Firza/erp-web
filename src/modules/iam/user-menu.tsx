import { Link, useRouterState } from '@tanstack/react-router'
import { ArrowLeftIcon, Building2Icon, KeyRoundIcon, LogOutIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { navAreaOf } from '@/app/navigation'
import { Avatar } from '@/components/avatar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { hasGroupArea } from './permissions'
import { useMe } from './session'
import { SignOutConfirm } from './sign-out'

interface UserMenuProps {
  /** `sidebar`: bottom of the rail or sidebar (tablet, desktop). `topBar`: mobile top app bar. */
  variant?: 'sidebar' | 'topBar'
  /** Sidebar only: the full sidebar (name and email) rather than the rail (avatar only). */
  expanded?: boolean
}

/**
 * The signed-in user's menu: who is signed in, the way into or out of the group area, "Change
 * password" (IAM-02) and "Sign out" with a confirmation. Renders nothing without a session (for example on the not-found page
 * of a visitor).
 */
export function UserMenu({ variant = 'sidebar', expanded = false }: UserMenuProps) {
  const { t } = useTranslation('iam')
  const { t: tc } = useTranslation()
  const me = useMe()
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const [confirmOpen, setConfirmOpen] = useState(false)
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
            <Avatar name={fullName} src={avatarUrl} size="sm" decorative />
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
          <DropdownMenuItem asChild>
            <Link to="/account/password">
              <KeyRoundIcon aria-hidden="true" />
              {t('changePassword.title')}
            </Link>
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
