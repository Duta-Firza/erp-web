import { useTranslation } from 'react-i18next'
import { SegmentedControl, type SegmentedOption } from '@/components/segmented-control'
import {
  changeLanguage,
  defaultLanguage,
  isLanguage,
  type Language,
  supportedLanguages,
} from '@/i18n'

export function LanguageSwitcher() {
  const { t, i18n } = useTranslation()
  const current: Language = isLanguage(i18n.resolvedLanguage)
    ? i18n.resolvedLanguage
    : defaultLanguage
  const options: SegmentedOption<Language>[] = supportedLanguages.map((language) => ({
    value: language,
    label: t(`language.${language}`),
    lang: language,
  }))

  return (
    <SegmentedControl
      label={t('language.label')}
      value={current}
      options={options}
      onValueChange={(language) => void changeLanguage(language)}
    />
  )
}
