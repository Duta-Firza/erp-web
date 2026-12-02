import { createFileRoute } from '@tanstack/react-router'
import { InfoIcon, LayoutGridIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { showcaseEnabled } from '@/app/dev/showcase'
import { LanguageSwitcher } from '@/components/language-switcher'
import { List, ListItem } from '@/components/list'
import { PageHeader } from '@/components/page-header'
import { ThemeSwitcher } from '@/components/theme-switcher'
import { Card, CardContent } from '@/components/ui/card'
import { AccountSection } from '@/modules/iam/account-section'
import { ServerStatusItem } from '@/modules/platform/server-status-item'

export const Route = createFileRoute('/_app/more')({
  component: MorePage,
})

/**
 * Account, settings and app information. Seams: the company switch (ORG-03) and the admin areas on
 * mobile (people, organisation, settings) are added here as they ship.
 */
function MorePage() {
  const { t } = useTranslation()

  return (
    <>
      <PageHeader title={t('pages.more.title')} description={t('pages.more.description')} />
      <div className="grid max-w-2xl gap-8">
        <AccountSection />
        <section aria-labelledby="more-preferences" className="grid gap-3">
          <h2 id="more-preferences" className="text-base font-semibold">
            {t('pages.more.preferences')}
          </h2>
          <Card>
            <CardContent className="grid gap-6">
              <ThemeSwitcher />
              <LanguageSwitcher />
            </CardContent>
          </Card>
        </section>

        <section aria-labelledby="more-about" className="grid gap-3">
          <h2 id="more-about" className="text-base font-semibold">
            {t('pages.more.about')}
          </h2>
          <List>
            <ListItem
              leading={<InfoIcon />}
              title={t('app.name')}
              description={t('pages.more.version', { version: __APP_VERSION__ })}
            />
            <ServerStatusItem />
            {showcaseEnabled && (
              <ListItem
                leading={<LayoutGridIcon />}
                title={t('pages.more.showcase')}
                description={t('pages.more.showcaseDescription')}
                to="/dev/components"
              />
            )}
          </List>
        </section>
      </div>
    </>
  )
}
