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
    name: 'BILO by Duta Firza',
    short_name: 'BILO',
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

test('the service worker precaches the app shell and never caches map tiles', async ({
  request,
}) => {
  const worker = await (await request.get('/sw.js')).text()
  // injectManifest (ADR 0013): the build replaced the placeholder with the precache list.
  expect(worker).not.toContain('__WB_MANIFEST')
  expect(worker).toContain('"url":"index.html"')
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

  test('opens Bantuan, its articles and its search offline, after a reload (OPS-06)', async ({
    page,
    context,
  }) => {
    await page.goto('/help')
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready
    })
    await page.reload()
    await expect
      .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
      .toBe(true)

    // No API at all: the guides come from the precache, without the session.
    await context.setOffline(true)
    await context.unrouteAll({ behavior: 'ignoreErrors' })

    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Bantuan' })).toBeVisible()
    await page.getByRole('searchbox', { name: 'Cari bantuan' }).fill('offline')
    await page.getByRole('link').filter({ hasText: 'Absen saat offline' }).first().click()
    await expect(page.getByRole('heading', { level: 1, name: 'Absen saat offline' })).toBeVisible()

    await page.goto('/help/install-app')
    await expect(
      page.getByRole('heading', { level: 1, name: 'Pasang aplikasi BILO' }),
    ).toBeVisible()

    await context.setOffline(false)
  })
})

test.describe('web push', () => {
  test.use({ serviceWorkers: 'allow' })

  test('hands a push to the worker, which tells the open app', async ({ page, context }) => {
    const cdp = await context.newCDPSession(page)
    await cdp.send('ServiceWorker.enable')
    const registered = new Promise<string>((resolve) => {
      cdp.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => {
        const registration = registrations.find((candidate) => !candidate.isDeleted)
        if (registration) resolve(registration.registrationId)
      })
    })
    await page.goto('/account')
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready
    })
    await page.reload()
    await expect
      .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
      .toBe(true)

    // The app hears about the push (to refresh its counts). Headless Chromium never grants the
    // notification permission, so the notification itself is covered by the unit tests.
    await page.evaluate(() => {
      const messages: unknown[] = []
      Object.assign(window, { swMessages: messages })
      navigator.serviceWorker.addEventListener('message', (event) => messages.push(event.data))
    })

    await cdp.send('ServiceWorker.deliverPushMessage', {
      origin: new URL(page.url()).origin,
      registrationId: await registered,
      data: JSON.stringify({
        v: 1,
        id: 'n-1',
        title: 'Persetujuan baru',
        body: 'Andi Pratama mengajukan cuti untuk 10–12 Des 2026.',
        url: '/df18/approvals/a-1',
        tag: 'approval:a-1',
      }),
    })

    await expect
      .poll(() => page.evaluate(() => (window as unknown as { swMessages: unknown[] }).swMessages))
      .toContainEqual({ type: 'erp:push-received' })
  })
})
