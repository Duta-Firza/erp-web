import { CircleUserRoundIcon, LogOutIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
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
import { useMe } from './session'
import { SignOutConfirm } from './sign-out'

/**
 * The signed-in user at the bottom of the sidebar or rail (tablet and desktop): opens a menu with
 * the account and "Sign out". Renders nothing without a session (for example on the not-found
 * page of a visitor).
 */
export function UserMenu({ expanded }: { expanded: boolean }) {
  const { t } = useTranslation('iam')
  const me = useMe()
  const [confirmOpen, setConfirmOpen] = useState(false)
  if (!me) return null
  const { fullName, email, avatarUrl } = me.user

  return (
    <>
      {/* Not modal: the confirmation dialog opens from a menu item without fighting over focus. */}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            className={cn(
              'h-auto min-h-11 w-full justify-start gap-3 px-2 py-1.5 lg:min-h-10',
              !expanded && 'size-11 justify-center p-0 lg:size-10',
            )}
            aria-label={expanded ? undefined : t('account.menu')}
          >
            {/* The rail shows an icon: initials would be visible text missing from the label. */}
            {expanded ? (
              <Avatar name={fullName} src={avatarUrl} size="sm" decorative />
            ) : (
              <CircleUserRoundIcon className="size-6" aria-hidden="true" />
            )}
            {expanded && (
              <span className="min-w-0 flex-1 text-left">
                <span className="block truncate text-sm font-medium">{fullName}</span>
                <span className="block truncate text-xs font-normal text-muted-foreground">
                  {email}
                </span>
              </span>
            )}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="start" className="w-64">
          <DropdownMenuLabel className="grid gap-0.5 px-3 py-2 lg:px-2">
            <span className="truncate text-sm font-medium text-foreground">{fullName}</span>
            <span className="truncate text-xs font-normal text-muted-foreground">{email}</span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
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
