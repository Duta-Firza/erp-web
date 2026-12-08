import type { BrowserContext, Page } from '@playwright/test'
import { problem } from '../src/test/fixtures'
import { employeeIds } from '../src/test/fixtures/employees'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

// ATT-06: the offline clock queue, with the network cut through context.setOffline.

const atHq = { latitude: -6.175092, longitude: 106.827153, accuracy: 12 }

async function locateAt(context: BrowserContext) {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation(atHq)
}

function todayCard(page: Page) {
  return page.getByRole('region', { name: 'Hari ini', exact: true })
}

test.beforeEach(({ api }) => {
  api.me = api.accounts['dewi@example.test'] ?? null
  api.attendanceConsents.add(employeeIds.dewi)
})

test('clocks in offline, then sends the event when back online', async ({ page, context, api }) => {
  await locateAt(context)
  await page.goto('/df')
  const card = todayCard(page)
  await expect(card.getByRole('button', { name: 'Absen Masuk' })).toBeEnabled()

  await context.setOffline(true)
  await expect(
    card.getByText('Kamu sedang offline. Absenmu akan dikirim begitu online lagi.'),
  ).toBeVisible()
  await card.getByRole('button', { name: 'Absen Masuk' }).click()
  await expect(
    page.getByText('Absenmu disimpan di perangkat dan akan dikirim begitu online lagi.'),
  ).toBeVisible()
  await expect(card.getByText('Menunggu dikirim')).toBeVisible()
  await expect(card.getByRole('button', { name: 'Absen Pulang' })).toBeVisible()
  await expectNoHorizontalOverflow(page)
  expect(api.clockRequests).toHaveLength(0)

  await context.setOffline(false)
  await expect(page.getByText('1 absen offline sudah terkirim.')).toBeVisible()
  await expect(card.getByText('Menunggu dikirim')).toHaveCount(0)
  await expect(card.getByRole('list').getByText('Offline', { exact: true })).toBeVisible()
  const [sent] = api.clockRequests
  expect(sent?.body).toMatchObject({ kind: 'in', source: 'offline' })
  expect(typeof sent?.body.clockOffsetMs).toBe('number')
  expect(sent?.key).toBeTruthy()
})

test('a refused offline event shows under "Tidak terkirim"', async ({ page, context, api }) => {
  api.clockResponder = (body) =>
    body.source === 'offline'
      ? { status: 409, json: problem(409, 'OFFLINE_EVENT_CONFLICT') }
      : undefined
  await locateAt(context)
  await page.goto('/df')
  const card = todayCard(page)
  await expect(card.getByRole('button', { name: 'Absen Masuk' })).toBeEnabled()
  await context.setOffline(true)
  await card.getByRole('button', { name: 'Absen Masuk' }).click()
  await expect(card.getByText('Menunggu dikirim')).toBeVisible()

  await context.setOffline(false)
  const notice = card.getByRole('region', { name: '1 absen tidak terkirim' })
  await expect(notice).toContainText('Urutan absen masuk dan pulang tidak sesuai')
  await expectNoHorizontalOverflow(page)
  await notice.getByRole('button', { name: 'Tutup' }).click()
  await expect(notice).toHaveCount(0)
  await expect(card.getByRole('button', { name: 'Absen Masuk' })).toBeVisible()
})

test('signing out with queued events warns first, then clears them', async ({
  page,
  context,
  api,
}) => {
  // The server is down for clock events: the event stays queued while online.
  api.clockResponder = () => ({ status: 503, json: problem(503, 'SERVICE_UNAVAILABLE') })
  await locateAt(context)
  await page.goto('/df')
  const card = todayCard(page)
  await expect(card.getByRole('button', { name: 'Absen Masuk' })).toBeEnabled()
  await context.setOffline(true)
  await card.getByRole('button', { name: 'Absen Masuk' }).click()
  await expect(card.getByText('Menunggu dikirim')).toBeVisible()
  await context.setOffline(false)

  await page.goto('/df/more')
  await page.getByRole('main').getByRole('button', { name: 'Keluar' }).click()
  const warning = page.getByRole('alertdialog', { name: '1 absen belum terkirim' })
  await expect(warning).toContainText(
    'Kalau kamu keluar sekarang, absen ini akan terhapus dari perangkat ini.',
  )
  await expectNoHorizontalOverflow(page)
  await warning.getByRole('button', { name: 'Tetap keluar' }).click()
  await expect(page).toHaveURL(/\/login/)
  const left = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const request = indexedDB.open('erp-offline', 1)
        request.onsuccess = () => {
          const count = request.result
            .transaction('clock-events')
            .objectStore('clock-events')
            .count()
          count.onsuccess = () => resolve(count.result)
        }
      }),
  )
  expect(left).toBe(0)
})
