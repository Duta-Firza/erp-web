import { BellIcon } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { type NavItem, useNavItems } from '@/app/navigation'
import { accountSections } from '@/modules/people/account/account-sections'
import type { MenuEntry } from './menu-search'

/** Hubs that only list other entries: the search offers those entries instead. */
const HUBS: ReadonlySet<NavItem['id']> = new Set(['more', 'groupMore'])

/** Sidebar groups named under a result, so "Pengaturan" reads "Pengaturan perusahaan". */
const NAMED_GROUPS: ReadonlySet<NavItem['group']> = new Set(['company', 'admin', 'group'])

/** How many suggestions show before anything is typed. */
const SUGGESTIONS = 8

export interface MenuEntries {
  entries: readonly MenuEntry[]
  /** The main menu's destinations, shown while the query is empty. */
  suggestions: readonly MenuEntry[]
}

/**
 * The places the person can open (PLT-05): the role-aware navigation of the current area (the same
 * list as the sidebar, so it never offers a page they cannot open), then "Notifikasi" and the
 * account pages. Labels follow the current language; the keywords hold both languages.
 */
export function useMenuEntries(): MenuEntries {
  const { t, i18n } = useTranslation()
  const { t: tPlatform } = useTranslation('platform')
  const items = useNavItems()
  const language = i18n.resolvedLanguage

  // biome-ignore lint/correctness/useExhaustiveDependencies: rebuilt when the language changes
  return useMemo(() => {
    const id = i18n.getFixedT('id')
    const en = i18n.getFixedT('en')
    const idPlatform = i18n.getFixedT('id', 'platform')
    const enPlatform = i18n.getFixedT('en', 'platform')
    const keywords = (...texts: (string | undefined)[]) => texts.filter(Boolean).join(' ')

    const navEntries: (MenuEntry & { main: boolean })[] = items
      .filter((item) => !HUBS.has(item.id))
      .map((item) => {
        const context = NAMED_GROUPS.has(item.group) ? t(`nav.groups.${item.group}`) : undefined
        return {
          key: `nav:${item.id}`,
          label: t(`nav.items.${item.id}`),
          context,
          icon: item.icon,
          target: { to: item.to, params: item.params },
          keywords: keywords(
            id(`nav.items.${item.id}`),
            en(`nav.items.${item.id}`),
            id(`globalSearch.synonyms.${item.id}`),
            en(`globalSearch.synonyms.${item.id}`),
            context,
          ),
          main: item.group === 'main' || item.group === 'group',
        }
      })

    const notifications: MenuEntry = {
      key: 'notifications',
      label: tPlatform('notifications.title'),
      icon: BellIcon,
      target: { to: '/notifications' },
      keywords: keywords(
        idPlatform('notifications.title'),
        enPlatform('notifications.title'),
        id('globalSearch.synonyms.notifications'),
        en('globalSearch.synonyms.notifications'),
      ),
    }

    const accountTitle = t('accountArea.title')
    const accountEntries: MenuEntry[] = accountSections.map((section) => {
      const labelKey =
        section.id === 'profile'
          ? 'accountArea.title'
          : (`accountArea.items.${section.id}` as const)
      return {
        key: `account:${section.id}`,
        label: t(labelKey),
        context: section.id === 'profile' ? undefined : accountTitle,
        icon: section.icon,
        target: { to: section.to },
        keywords: keywords(
          id(labelKey),
          en(labelKey),
          id(`globalSearch.synonyms.account.${section.id}`),
          en(`globalSearch.synonyms.account.${section.id}`),
          section.id === 'profile'
            ? undefined
            : `${id('accountArea.title')} ${en('accountArea.title')}`,
        ),
      }
    })

    const entries = [
      ...navEntries.map(({ main: _main, ...entry }) => entry),
      notifications,
      ...accountEntries,
    ]
    const suggestions = navEntries
      .filter((entry) => entry.main)
      .slice(0, SUGGESTIONS)
      .map(({ main: _main, ...entry }) => entry)
    return { entries, suggestions }
  }, [items, language, t, tPlatform])
}
