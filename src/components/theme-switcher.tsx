import { MonitorIcon, MoonIcon, SunIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { type ThemePreference, useTheme } from '@/app/theme'
import { SegmentedControl, type SegmentedOption } from '@/components/segmented-control'

export function ThemeSwitcher() {
  const { t } = useTranslation()
  const { preference, setPreference } = useTheme()
  const options: SegmentedOption<ThemePreference>[] = [
    { value: 'light', label: t('theme.light'), icon: SunIcon },
    { value: 'dark', label: t('theme.dark'), icon: MoonIcon },
    { value: 'system', label: t('theme.system'), icon: MonitorIcon },
  ]

  return (
    <SegmentedControl
      label={t('theme.label')}
      value={preference}
      options={options}
      onValueChange={setPreference}
    />
  )
}
