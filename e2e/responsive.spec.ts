import { appRoutes } from './routes'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

// Runs once per viewport project (360, 768 and 1280 px wide).
for (const route of appRoutes) {
  test(`${route.name} (${route.path}) has no horizontal overflow`, async ({
    page,
    api,
  }, testInfo) => {
    if (route.signedOut) api.signOut()
    if (route.persona) api.me = api.accounts[route.persona] ?? null
    route.setup?.(api)
    await page.goto(route.path)
    await expect(page.getByRole('main')).toBeVisible()
    await expect(page.getByRole('heading', { level: 1, name: route.heading })).toBeVisible()
    if (!route.noShell) {
      await expect(page.getByRole('navigation', { name: 'Navigasi utama' })).toBeVisible()
    }

    await expectNoHorizontalOverflow(page)

    // Saved under test-results/ (gitignored) and attached to the HTML report.
    const screenshot = await page.screenshot({
      path: `test-results/screenshots/${testInfo.project.name}/${route.name}.png`,
      fullPage: true,
    })
    await testInfo.attach(`${route.name}-${testInfo.project.name}`, {
      body: screenshot,
      contentType: 'image/png',
    })
  })
}

test('main screens in dark mode have no horizontal overflow', async ({ page }, testInfo) => {
  await page.addInitScript(() => window.localStorage.setItem('erp.theme', 'dark'))
  for (const route of appRoutes.filter(({ name }) => ['home', 'more'].includes(name))) {
    await page.goto(route.path)
    await expect(page.getByRole('heading', { level: 1, name: route.heading })).toBeVisible()
    await expect(page.locator('html')).toHaveClass(/dark/)
    await expectNoHorizontalOverflow(page)
    await page.screenshot({
      path: `test-results/screenshots/${testInfo.project.name}/${route.name}-dark.png`,
      fullPage: true,
    })
  }
})

test('the overflow guard fails when an element is wider than the viewport', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    const wide = document.createElement('div')
    wide.style.width = `${window.innerWidth + 40}px`
    wide.style.height = '1px'
    document.body.append(wide)
  })

  await expect(expectNoHorizontalOverflow(page)).rejects.toThrow(/Horizontal overflow/)
})
