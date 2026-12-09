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
import type { MeCompany, MeResponse, RoleCode } from '@/api/generated/model'
import { type NavArea, navAreaOf, useActiveCompany } from '@/app/navigation'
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
import { findCompany, lastCompanyCode } from '@/modules/org/active-company'
import { accountSections } from '@/modules/people/account/account-sections'
import { LanguageRadioItems, useLanguageChoice } from '@/modules/people/account/language-menu'
import { hasGroupArea } from './permissions'
import { useMeQuery } from './session'
import { SignOutConfirm } from './sign-out'

/**
 * The roles under the name: those in the company of the URL, the group roles in the group area, and
 * elsewhere (Akun saya, Notifikasi, Bantuan) those in the company `/` opens. A Group Super Admin may
 * hold no role in a company itself, so the group roles stand in.
 */
export function contextRoles(
  me: MeResponse,
  area: NavArea,
  active: MeCompany | undefined,
): readonly RoleCode[] {
  if (area === 'group') return me.groupRoles
  const company =
    active ??
    findCompany(me, lastCompanyCode() ?? '') ??
    me.companies.find((candidate) => candidate.id === me.defaultCompanyId) ??
    me.companies[0]
  return company?.roles.length ? company.roles : me.groupRoles
}

interface UserMenuProps {
  /**
   * `topBar`: the avatar alone, at the end of the phone's top app bar; its menu also holds "Mode
   * gelap" and the language. `header`: the avatar with the name and the roles under it, at the end
   * of the content header from 768 px, where the language and theme buttons sit beside it, so its
   * menu leaves them out (owner decisions, 2026-12-09). Long text ends in "…".
   */
  variant?: 'topBar' | 'header'
}

/**
 * The signed-in user's menu. It shows who is signed in, the way into or out of the group area, the
 * account pages (PPL-05: "Akun saya" and its sections), on phones the "Mode gelap" switch and the
 * language, then help, feedback and "Sign out" with a confirmation. Renders nothing without a session (for example on the not-found
 * page of a visitor).
 */
export function UserMenu({ variant = 'topBar' }: UserMenuProps) {
  const { t } = useTranslation('iam')
  const { t: tc } = useTranslation()
  const meQuery = useMeQuery()
  const me = meQuery.data
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const [confirmOpen, setConfirmOpen] = useState(false)
  const feedback = useFeedback()
  const { resolvedTheme, setPreference } = useTheme()
  const active = useActiveCompany()
  const language = useLanguageChoice()
  if (!me) return null
  const { fullName, email, avatarUrl } = me.user
  const area = navAreaOf(pathname)
  const inGroupArea = area === 'group'
  const header = variant === 'header'
  const roles = header
    ? contextRoles(me, area, active)
        .map((role) => tc(`roles.${role}`))
        .join(' · ')
    : ''

  return (
    <>
      {/* Not modal: the confirmation dialog opens from a menu item without fighting over focus. */}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            className={cn(
              // The avatar sits flush with the page edge, like the icon buttons beside it.
              '-mr-2',
              header
                ? 'h-11 max-w-60 justify-start gap-2.5 rounded-full py-1 pr-3 pl-1 lg:h-10'
                : 'size-11 rounded-full p-0 lg:size-10',
            )}
          >
            <Avatar
              name={fullName}
              src={avatarUrl}
              size="sm"
              decorative
              onImageError={refetchOnImageError(meQuery)}
            />
            {header ? (
              <>
                {/* The spaces are text nodes, so the name reads "Menu akun: Siti Rahma, Admin HR". */}
                <span className="sr-only">{t('account.menu')}:</span>{' '}
                <span className="grid min-w-0 text-left leading-tight">
                  <span className="truncate text-sm font-medium">{fullName}</span>
                  {roles && (
                    <>
                      <span className="sr-only">,</span>{' '}
                      <span className="truncate text-xs font-normal text-muted-foreground">
                        {roles}
                      </span>
                    </>
                  )}
                </span>
              </>
            ) : (
              // A visible label would not fit; the initials are decorative.
              <span className="sr-only">{t('account.menu')}</span>
            )}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="bottom" align="end" className="w-64">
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
          {!header && (
            <>
              <DropdownMenuSeparator />
              {/* A quick switch (PPL-05, 2026-12-09): on saves "Gelap", off saves "Terang". "Akun
                  saya" also offers "Sistem". The menu stays open so the change is visible. */}
              <DropdownMenuCheckboxItem
                className="pl-3"
                checked={resolvedTheme === 'dark'}
                onCheckedChange={(checked) => setPreference(checked ? 'dark' : 'light')}
                onSelect={(event) => event.preventDefault()}
              >
                <MoonIcon aria-hidden="true" />
                {tc('theme.darkMode')}
              </DropdownMenuCheckboxItem>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="px-3 pt-2 pb-1">
                {tc('language.label')}
              </DropdownMenuLabel>
              <LanguageRadioItems choice={language} keepOpen />
              <DropdownMenuSeparator />
            </>
          )}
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
