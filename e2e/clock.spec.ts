import type { BrowserContext, Page } from '@playwright/test'
import { policyFixture } from '../src/test/fixtures/attendance'
import { employeeIds } from '../src/test/fixtures/employees'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

// ATT-04: clock in and out from the Today card, with a mocked device location.

const ids = { df: '01938000-0000-7000-8000-0000000000d1' }
/** About 33 m from "Kantor Pusat Jakarta" (radius 100 m). */
const atHq = { latitude: -6.175092, longitude: 106.827153, accuracy: 12 }
/** About 3 km from every DF location. */
const outside = { latitude: -6.2, longitude: 106.84, accuracy: 15 }

async function locateAt(context: BrowserContext, position: typeof atHq) {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation(position)
}

function todayCard(page: Page) {
  return page.getByRole('region', { name: 'Hari ini' })
}

test.beforeEach(({ api }) => {
  api.me = api.accounts['dewi@example.test'] ?? null
})

test('first clock-in with consent inside a location, then clock-out', async ({
  page,
  context,
  api,
}) => {
  await locateAt(context, atHq)
  await page.goto('/df')
  const card = todayCard(page)
  await expect(card.getByText('Belum absen masuk')).toBeVisible()

  await card.getByRole('button', { name: 'Absen Masuk' }).click()
  const consent = page.getByRole('dialog', { name: 'Sebelum absen pertama' })
  await expect(consent.getByText(/disimpan selama 365 hari/)).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await consent.getByRole('button', { name: 'Saya mengerti' }).click()

  await expect(
    page.getByText(/^Absen masuk tercatat pukul .* · Di Kantor Pusat Jakarta · 33 m$/),
  ).toBeVisible()
  await expect(card.getByText('Akurasi ±12 m · Di Kantor Pusat Jakarta · 33 m')).toBeVisible()
  await expect(card.getByText(/^Absen masuk pukul/)).toBeVisible()
  expect(api.attendanceConsents.has(employeeIds.dewi)).toBe(true)

  await card.getByRole('button', { name: 'Lihat peta' }).click()
  await expect(card.getByRole('region', { name: 'Peta absen terakhir' })).toBeVisible()
  await expectNoHorizontalOverflow(page)

  await card.getByRole('button', { name: 'Absen Pulang' }).click()
  await expect(page.getByText(/^Absen pulang tercatat pukul/)).toBeVisible()
  await expect(card.getByText(/^Absen pulang pukul/)).toBeVisible()
  await expect(card.getByRole('button', { name: 'Absen Masuk' })).toBeVisible()
  await expect(card.getByRole('list').getByRole('listitem')).toHaveCount(2)

  const [clockIn, clockOut] = api.clockRequests
  expect(clockIn?.body).toMatchObject({
    kind: 'in',
    location: { latitude: -6.175092, longitude: 106.827153, accuracyM: 12 },
  })
  expect(clockOut?.body.kind).toBe('out')
  expect(clockIn?.key).toBeTruthy()
  expect(clockOut?.key).not.toBe(clockIn?.key)
})

test('outside a location with a required note, sent again with the same key', async ({
  page,
  context,
  api,
}) => {
  api.attendanceConsents.add(employeeIds.dewi)
  api.attendancePolicies.set(ids.df, {
    ...policyFixture(),
    noteRequiredWhenFlagged: true,
  })
  await locateAt(context, outside)
  await page.goto('/df')
  const card = todayCard(page)

  await card.getByRole('button', { name: 'Absen Masuk' }).click()
  const sheet = page.getByRole('dialog', { name: 'Catatan wajib diisi' })
  await expect(sheet).toContainText('Di luar lokasi')
  await sheet.getByRole('textbox', { name: /^Catatan/ }).fill('Kunjungan ke klien di Kuningan')
  await expectNoHorizontalOverflow(page)
  await sheet.getByRole('button', { name: 'Kirim absen' }).click()

  await expect(
    page.getByText(
      /^Absen masuk tercatat .* Di luar lokasi kerja · \d+,\d km dari Kantor Pusat Jakarta$/,
    ),
  ).toBeVisible()
  const events = card.getByRole('list')
  await expect(events.getByText('Di luar lokasi', { exact: true })).toBeVisible()
  await expect(events.getByText('Catatan: Kunjungan ke klien di Kuningan')).toBeVisible()
  const [first, second] = api.clockRequests
  expect(first?.body.note).toBeUndefined()
  expect(second?.key).toBe(first?.key)
  expect(second?.body).toEqual({ ...first?.body, note: 'Kunjungan ke klien di Kuningan' })
})

test('low accuracy: "Tetap kirim" sends the event, flagged', async ({ page, context, api }) => {
  api.attendanceConsents.add(employeeIds.dewi)
  await locateAt(context, { ...atHq, accuracy: 250 })
  await page.goto('/df')
  const card = todayCard(page)

  await card.getByRole('button', { name: 'Absen Masuk' }).click()
  const sheet = page.getByRole('dialog', { name: 'Akurasi lokasi ±250 m' })
  await expect(sheet).toBeVisible()
  expect(api.clockRequests).toHaveLength(0)
  await sheet.getByRole('button', { name: 'Tetap kirim' }).click()

  await expect(page.getByText(/^Absen masuk tercatat/)).toBeVisible()
  await expect(card.getByRole('list').getByText('Akurasi rendah')).toBeVisible()
  expect(api.clockRequests[0]?.body.location?.accuracyM).toBe(250)
})

test('a denied permission explains how to allow location and sends nothing', async ({
  page,
  context,
  api,
}) => {
  api.attendanceConsents.add(employeeIds.dewi)
  await context.clearPermissions()
  await page.goto('/df')
  const card = todayCard(page)

  await card.getByRole('button', { name: 'Absen Masuk' }).click()
  const help = page.getByRole('dialog', { name: 'Izinkan akses lokasi' })
  await expect(help.getByRole('heading', { name: 'Android (Chrome)' })).toBeVisible()
  await expect(help.getByRole('heading', { name: 'iPhone (Safari)' })).toBeVisible()
  await expect(help.getByText(/absenmu belum dikirim/)).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await help.getByRole('button', { name: 'Selesai' }).click()

  await expect(card.getByText(/Akses lokasi (ditolak|diblokir)/)).toBeVisible()
  await expect(card.getByRole('button', { name: 'Cara mengizinkan lokasi' })).toBeVisible()
  expect(api.clockRequests).toHaveLength(0)
})

test('clock-in too early says when it opens', async ({ page, context, api }) => {
  api.attendanceConsents.add(employeeIds.dewi)
  api.clockResponder = () => ({
    status: 422,
    json: {
      type: '/problems/clock-in-too-early',
      title: 'CLOCK_IN_TOO_EARLY',
      status: 422,
      code: 'CLOCK_IN_TOO_EARLY',
      detail: 'too early',
      instance: '/api',
      requestId: 'e2e',
      opensAt: '2026-12-04T23:00:00Z',
    },
  })
  await locateAt(context, atHq)
  await page.goto('/df')
  const card = todayCard(page)
  await card.getByRole('button', { name: 'Absen Masuk' }).click()
  await expect(card.getByRole('alert')).toHaveText('Absen masuk baru dibuka pukul 06.00.')
})

test('offline without offline events allowed: the button is disabled with a notice', async ({
  page,
  context,
  api,
}) => {
  api.attendancePolicies.set(ids.df, { ...policyFixture(), allowOffline: false })
  await page.goto('/df')
  const card = todayCard(page)
  await expect(card.getByRole('button', { name: 'Absen Masuk' })).toBeEnabled()
  await context.setOffline(true)
  await expect(card.getByRole('button', { name: 'Absen Masuk' })).toBeDisabled()
  await expect(card.getByText(/Absen bisa dilakukan begitu perangkatmu terhubung/)).toBeVisible()
  await context.setOffline(false)
})

test('a member without an employment sees no Today card', async ({ page, api }) => {
  api.me = api.accounts['admin@example.test'] ?? null
  await page.goto('/df')
  await expect(page.getByRole('heading', { level: 1, name: 'Beranda' })).toBeVisible()
  await expect(page.getByText('Segera hadir')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Hari ini' })).toHaveCount(0)
})
