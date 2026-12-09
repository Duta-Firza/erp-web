import { LanguagesIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useUpdateMe } from '@/api/generated/endpoints/me/me'
import { problemMessage } from '@/api/problem-message'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
  applyUserLanguage,
  changeLanguage,
  defaultLanguage,
  isLanguage,
  type Language,
  supportedLanguages,
} from '@/i18n'
import { useMe } from '@/modules/iam/session'
import { useApplySavedUser } from './use-apply-saved-user'

/**
 * The language switch in the content header (PPL-05 change, 2026-12-09). Signed in, it saves the
 * account's language (`PATCH /me`, as "Akun saya" does), so it follows the person to every device and
 * their emails. Without a session (the not-found page of a visitor), it is this device's choice.
 */
export function LanguageMenu() {
  const { t } = useTranslation()
  const { i18n } = useTranslation()
  const me = useMe()
  const update = useUpdateMe()
  const applySavedUser = useApplySavedUser()
  const current: Language = isLanguage(i18n.resolvedLanguage)
    ? i18n.resolvedLanguage
    : defaultLanguage

  const pick = async (value: string) => {
    if (!isLanguage(value) || value === current) return
    if (!me) {
      await changeLanguage(value)
      return
    }
    try {
      const saved = await update.mutateAsync({ data: { locale: value } })
      applySavedUser(saved)
      await applyUserLanguage(saved.locale)
    } catch (error) {
      toast.error(problemMessage(t, error))
    }
  }

  return (
    // Not modal, like the user menu beside it.
    <DropdownMenu modal={false}>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              className="gap-1.5 px-2.5 text-muted-foreground lg:px-2"
              disabled={update.isPending}
            >
              <LanguagesIcon aria-hidden="true" />
              {/* The spaces are text nodes, so the accessible name keeps them: "Bahasa: ID". */}
              <span className="sr-only">{t('language.label')}:</span>{' '}
              <span className="text-sm font-medium">{current.toUpperCase()}</span>
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={8}>
          {t('language.label')}
        </TooltipContent>
      </Tooltip>
      <DropdownMenuContent side="bottom" align="end" className="w-52">
        <DropdownMenuLabel className="px-3 py-2 text-xs font-medium text-muted-foreground lg:px-2">
          {t('language.label')}
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup value={current} onValueChange={(value) => void pick(value)}>
          {supportedLanguages.map((language) => (
            <DropdownMenuRadioItem
              key={language}
              value={language}
              lang={language}
              className="pl-3 lg:pl-2"
            >
              {t(`language.${language}`)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
