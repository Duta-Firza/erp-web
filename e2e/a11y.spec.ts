import AxeBuilder from '@axe-core/playwright'
import { appRoutes } from './routes'
import { expect, test } from './support/test'

// WCAG 2.2 AA (including colour contrast) on every route, in both themes, at every width.
for (const colorScheme of ['light', 'dark'] as const) {
  for (const route of appRoutes) {
    test(`${route.name} meets WCAG AA in the ${colorScheme} theme`, async ({ page, api }) => {
      if (route.signedOut) api.signOut()
      if (route.persona) api.me = api.accounts[route.persona] ?? null
      route.setup?.(api)
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      await page.goto(route.path)
      await expect(page.getByRole('heading', { level: 1, name: route.heading })).toBeVisible()

      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()

      const summary = results.violations.map(
        (violation) =>
          `${violation.id}: ${violation.help}\n  ${violation.nodes
            .slice(0, 5)
            .map((node) => `${node.target.join(' ')} — ${node.failureSummary ?? ''}`)
            .join('\n  ')}`,
      )
      expect(summary, summary.join('\n\n')).toEqual([])
    })
  }
}
