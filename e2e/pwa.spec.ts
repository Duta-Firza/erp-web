import { expect, test } from './support/test'

// The service worker and the manifest do not depend on the viewport: check them once.
test.beforeEach(() => {
  test.skip(test.info().project.name !== 'desktop-1280', 'viewport independent')
})

test('the web app manifest describes an installable app', async ({ page, request }) => {
  await page.goto('/')
  const href = await page.locator('link[rel="manifest"]').getAttribute('href')
  expect(href).toBeTruthy()

  const response = await request.get(href ?? '')
  expect(response.ok()).toBe(true)
  const manifest = await response.json()
  expect(manifest).toMatchObject({
    name: 'Duta Firza ERP',
    short_name: 'DF ERP',
    lang: 'id',
    display: 'standalone',
    start_url: '/',
  })
  const sizes = manifest.icons.map((icon: { sizes: string }) => icon.sizes)
  expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']))
  expect(manifest.icons.some((icon: { purpose?: string }) => icon.purpose === 'maskable')).toBe(
    true,
  )
})

test('the service worker never precaches or caches map tiles', async ({ request }) => {
  const worker = await (await request.get('/sw.js')).text()
  expect(worker).toContain('precacheAndRoute')
  // Only the precache and the navigation fallback: no runtime caching of cross-origin requests.
  expect(worker).not.toMatch(/openstreetmap|CacheFirst|StaleWhileRevalidate|NetworkFirst/)
})

test.describe('offline app shell', () => {
  test.use({ serviceWorkers: 'allow' })

  test('serves the app shell offline but never answers /api with it', async ({ page, context }) => {
    await page.goto('/')
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready
    })
    // The first load is not controlled yet. Reload so the active worker takes over.
    await page.reload()
    await expect
      .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
      .toBe(true)

    // Drop the API mock: offline, nothing may answer /api.
    await context.unrouteAll({ behavior: 'ignoreErrors' })
    await context.setOffline(true)

    await page.goto('/some/deep/link')
    await expect(
      page.getByRole('heading', { level: 1, name: 'Halaman tidak ditemukan' }),
    ).toBeVisible()

    await expect(page.goto('/api/health')).rejects.toThrow()

    await context.setOffline(false)
  })
})
