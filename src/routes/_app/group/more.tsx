import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { groupNavItems } from '@/app/navigation'
import { List, ListItem } from '@/components/list'
import { PageHeader } from '@/components/page-header'
import { AccountSection } from '@/modules/iam/account-section'
import { useMe } from '@/modules/iam/session'

/**
 * "Lainnya" in the group area: the group pages that do not fit the phone's tab bar (four or five
 * tabs), and the way back to the app, then the account. The sidebar lists them on larger screens.
 */
export const Route = createFileRoute('/_app/group/more')({
  component: GroupMorePage,
})

function GroupMorePage() {
  const { t } = useTranslation()
  const me = useMe()
  const items = groupNavItems(me).filter((item) => item.desktopOnly)
  return (
    <>
      <PageHeader
        title={t('pages.groupMore.title')}
        description={t('pages.groupMore.description')}
      />
      <div className="grid max-w-2xl gap-8">
        {items.length > 0 && (
          <List>
            {items.map((item) => (
              <ListItem
                key={item.id}
                leading={<item.icon />}
                title={t(`nav.items.${item.id}`)}
                description={
                  item.id === 'groupAdmins' ||
                  item.id === 'groupAudit' ||
                  item.id === 'groupSettings' ||
                  item.id === 'backToApp'
                    ? t(`pages.groupMore.descriptions.${item.id}`)
                    : undefined
                }
                to={item.to}
              />
            ))}
          </List>
        )}
        <AccountSection />
      </div>
    </>
  )
}
