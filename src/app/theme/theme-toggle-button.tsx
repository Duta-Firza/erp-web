import { MoonIcon, SunIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTheme } from './theme-provider'

/**
 * The theme switch in the content header (PPL-05 change, 2026-12-09): one tap between light and
 * dark, saved on this device like "Mode gelap" in the user menu. The icon and the label name what a
 * tap does.
 */
export function ThemeToggleButton() {
  const { t } = useTranslation()
  const { resolvedTheme, setPreference } = useTheme()
  const dark = resolvedTheme === 'dark'
  const label = dark ? t('theme.switchToLight') : t('theme.switchToDark')
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="text-muted-foreground"
          aria-label={label}
          onClick={() => setPreference(dark ? 'light' : 'dark')}
        >
          {dark ? <SunIcon /> : <MoonIcon />}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={8}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}
