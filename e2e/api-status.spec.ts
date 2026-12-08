import { expect, test } from './support/test'

// The More page shows whether the API answers, through the generated health query.
test('shows the server as connected when the health check succeeds', async ({ page }) => {
  await page.route('**/api/health', (route) => route.fulfill({ json: { status: 'ok' } }))
  await page.goto('/df/more')

  await expect(page.getByText('Terhubung')).toBeVisible()
  await expect(page.getByText('Semua layanan berjalan normal.')).toBeVisible()
})

test('shows the server as unavailable, with the translated reason, on a problem response', async ({
  page,
}) => {
  await page.route('**/api/health', (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/problem+json',
      body: JSON.stringify({
        type: '/problems/service-unavailable',
        title: 'Service Unavailable',
        status: 503,
        code: 'SERVICE_UNAVAILABLE',
        detail: 'Maintenance',
        instance: '/api/health',
        requestId: 'e2e',
      }),
    }),
  )
  await page.goto('/df/more')

  // The query retries server errors twice (about 3 seconds) before giving up.
  await expect(page.getByText('Tidak terhubung')).toBeVisible({ timeout: 15_000 })
  await expect(
    page.getByText('Layanan sedang tidak tersedia. Datamu aman. Coba lagi beberapa saat lagi, ya.'),
  ).toBeVisible()
})

test('sends a request ID and the language with each API call', async ({ page }) => {
  const request = page.waitForRequest('**/api/health')
  await page.route('**/api/health', (route) => route.fulfill({ json: { status: 'ok' } }))
  await page.goto('/df/more')

  const headers = (await request).headers()
  expect(headers['x-request-id']).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-/)
  expect(headers['accept-language']).toBe('id')
})
