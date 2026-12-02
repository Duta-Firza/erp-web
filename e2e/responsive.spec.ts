import { expect, test } from '@playwright/test'
import { appRoutes } from './routes'
import { expectNoHorizontalOverflow } from './support/overflow'

// Runs once per viewport project (360, 768 and 1280 px wide).
for (const route of appRoutes) {
  test(`${route.name} (${route.path}) has no horizontal overflow`, async ({ page }, testInfo) => {
    await page.goto(route.path)
    await expect(page.getByRole('main')).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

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
