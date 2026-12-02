import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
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

  return (
    <fieldset className="flex flex-wrap items-center gap-2">
      <legend className="mb-2 text-sm font-medium text-muted-foreground">
        {t('language.label')}
      </legend>
      {supportedLanguages.map((language) => (
        <Button
          key={language}
          type="button"
          variant={language === current ? 'default' : 'outline'}
          aria-pressed={language === current}
          lang={language}
          onClick={() => void changeLanguage(language)}
        >
          {t(`language.${language}`)}
        </Button>
      ))}
    </fieldset>
  )
}
