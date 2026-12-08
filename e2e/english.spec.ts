import type { Page } from '@playwright/test'
import { appRoutes } from './routes'
import { expect, test } from './support/test'

// OPS-07: only Indonesian is bundled with the app; English loads on demand, and the `brand` and
// `dev` strings load with their pages. Every page must still be fully translated in English. One
// width is enough here: the responsive spec covers the layouts.

/** Words in the page text that look like a raw i18n key (`today.showMap`), not like an email. */
async function rawKeys(page: Page): Promise<string[]> {
  // The rendered text, with block elements apart. Technical IDs in <code> (job and queue names,
  // releases) are not UI strings.
  const text = await page.evaluate(() => {
    const codes = [...document.body.querySelectorAll('code')]
    for (const code of codes) code.style.display = 'none'
    // biome-ignore lint/performance/useDomNodeTextContent: innerText keeps block elements apart
    const visible = document.body.innerText
    for (const code of codes) code.style.removeProperty('display')
    return visible
  })
  return text
    .split(/\s+/)
    .map((word) => word.replace(/^[("'“]+|[)"'”.,:;!?]+$/g, ''))
    .filter(
      (word) =>
        /^[a-z][a-zA-Z0-9]*(\.[a-zA-Z][a-zA-Z0-9]*)+$/.test(word) &&
        !/\.(test|com|org|id|co|net)$/.test(word),
    )
}

for (const route of appRoutes) {
  test(`${route.name} (${route.path}) is fully translated in English`, async ({
    page,
    api,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-1280', 'one width is enough')
    if (route.signedOut) {
      api.signOut()
      // The device's choice, as on the public pages.
      await page.addInitScript(() => window.localStorage.setItem('erp.language', 'en'))
    } else {
      const account = route.persona ? api.accounts[route.persona] : api.me
      if (!account) throw new Error(`Unknown persona ${route.persona}`)
      api.me = { ...account, user: { ...account.user, locale: 'en' } }
    }
    route.setup?.(api)

    await page.goto(route.path)

    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    if (!route.noShell) {
      await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible()
    }
    expect(await rawKeys(page)).toEqual([])
  })
}
