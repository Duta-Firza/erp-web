import type { Page } from '@playwright/test'
import type {
  CreateWorkLocationRequest,
  MeResponse,
  ReverseGeocodeRequest,
} from '../src/api/generated/model'
import { meFixtures } from '../src/test/fixtures'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

// ORG-04: work locations with a map pin, a radius and archive.

function isDesktop(page: Page): boolean {
  return (page.viewportSize()?.width ?? 0) >= 1024
}

async function openLocation(page: Page, name: string) {
  if (isDesktop(page)) {
    await page.getByRole('button', { name: `Ubah ${name}` }).click()
  } else {
    await page
      .getByRole('list', { name: 'Daftar lokasi kerja' })
      .getByRole('button', { name: new RegExp(name) })
      .click()
  }
}

test('a company admin adds a location by tapping the map', async ({ page, api }) => {
  await page.goto('/df/settings/locations')
  await expect(page.getByRole('heading', { level: 1, name: 'Lokasi kerja' })).toBeVisible()
  await page.getByRole('button', { name: 'Tambah lokasi' }).click()

  const form = page.getByRole('dialog', { name: 'Tambah lokasi kerja' })
  await expect(form).toBeVisible()
  const map = form.getByRole('region', { name: 'Peta lokasi' })
  await expect(map.getByText('kontributor OpenStreetMap')).toBeVisible()
  await expectNoHorizontalOverflow(page)

  // Typed coordinates show the pin; a tap moves it.
  await form.getByLabel(/^Lintang/).fill('-6,2')
  await form.getByLabel(/^Bujur/).fill('106.8')
  await expect(map.locator('.location-pin')).toBeVisible()
  await expect(map.locator('path.location-radius')).toBeVisible()
  await map.locator('.leaflet-container').click({ position: { x: 60, y: 60 } })
  await expect(form.getByLabel(/^Lintang/)).not.toHaveValue('-6,2')

  await form.getByLabel(/^Nama lokasi/).fill('Kantor Cabang Bandung')
  await form.getByLabel(/^Kode/).fill('bdg-01')
  await form.getByRole('button', { name: 'Simpan' }).click()

  await expect(page.getByText('Sip, Kantor Cabang Bandung sudah ditambahkan.')).toBeVisible()
  const [created] = api
    .requestsTo('POST', '/api/v1/work-locations')
    .map((entry) => entry.body as CreateWorkLocationRequest)
  expect(created).toMatchObject({
    name: 'Kantor Cabang Bandung',
    code: 'BDG-01',
    radiusM: 100,
    timezone: 'Asia/Jakarta',
  })
  expect(created?.latitude).toBeGreaterThanOrEqual(-90)
  expect(created?.latitude).not.toBe(-6.2)
  await expect(page.getByText('Kantor Cabang Bandung', { exact: true }).first()).toBeVisible()
})

test('uses the device location and shows its accuracy', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: -6.914744, longitude: 107.60981, accuracy: 12 })
  await page.goto('/df/settings/locations')
  await page.getByRole('button', { name: 'Tambah lokasi' }).click()
  const form = page.getByRole('dialog', { name: 'Tambah lokasi kerja' })

  await form.getByRole('button', { name: 'Gunakan lokasi saya saat ini' }).click()

  await expect(form.getByText('Lokasi perangkat ditemukan, akurasi ±12 m.')).toBeVisible()
  await expect(form.getByLabel(/^Lintang/)).toHaveValue('-6.914744')
  await expect(form.getByLabel(/^Bujur/)).toHaveValue('107.60981')
})

test('a pasted coordinate pair fills both fields, and a taken code is explained', async ({
  page,
}) => {
  await page.goto('/df/settings/locations')
  await page.getByRole('button', { name: 'Tambah lokasi' }).click()
  const form = page.getByRole('dialog', { name: 'Tambah lokasi kerja' })

  await form.getByLabel(/^Lintang/).fill('-6.175392, 106.827153')
  await expect(form.getByLabel(/^Lintang/)).toHaveValue('-6.175392')
  await expect(form.getByLabel(/^Bujur/)).toHaveValue('106.827153')
  await form.getByLabel(/^Nama lokasi/).fill('Kantor Kedua')
  await form.getByLabel(/^Kode/).fill('JKT-HQ')
  await form.getByLabel(/^Radius/).fill('10')
  await form.getByRole('button', { name: 'Simpan' }).click()
  await expect(form.getByText('Radius harus bilangan bulat 25–2000 m.')).toBeVisible()

  await form.getByLabel(/^Radius/).fill('200')
  await form.getByRole('button', { name: 'Simpan' }).click()
  await expect(
    form.getByText('Kode ini sudah dipakai lokasi lain di perusahaan ini.'),
  ).toBeVisible()
})

test('archives a location and restores it', async ({ page }) => {
  await page.goto('/df/settings/locations')
  await openLocation(page, 'Gudang Bekasi')
  const form = page.getByRole('dialog', { name: 'Ubah Gudang Bekasi' })
  await form.getByRole('button', { name: 'Arsipkan' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Arsipkan' }).click()

  await expect(page.getByText('Gudang Bekasi diarsipkan.')).toBeVisible()
  await expect(page.getByText('Gudang Bekasi', { exact: true })).toHaveCount(0)

  // Show archived locations too.
  if (isDesktop(page)) {
    await page.getByLabel('Status').selectOption('all')
  } else {
    await page.getByRole('button', { name: 'Filter' }).click()
    const sheet = page.getByRole('dialog', { name: 'Filter' })
    await sheet.getByText('Termasuk yang diarsipkan').click()
    await sheet.getByRole('button', { name: 'Terapkan' }).click()
  }
  await expect(page).toHaveURL(/status=all/)
  await openLocation(page, 'Gudang Bekasi')
  await page
    .getByRole('dialog', { name: 'Ubah Gudang Bekasi' })
    .getByRole('button', { name: 'Pulihkan' })
    .click()
  await expect(page.getByText('Gudang Bekasi dipulihkan.')).toBeVisible()
})

test('an HR admin sees the locations read-only', async ({ page, api }) => {
  api.me = meFixtures.companyAdmin
  await page.goto('/df/settings/locations')

  await expect(
    page.getByText('Kamu bisa melihat lokasi kerja, tapi belum bisa mengubahnya.'),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'Tambah lokasi' })).toHaveCount(0)
  if (isDesktop(page)) {
    await page.getByRole('button', { name: 'Lihat Kantor Pusat Jakarta' }).click()
  } else {
    await page
      .getByRole('list', { name: 'Daftar lokasi kerja' })
      .getByRole('button', { name: /Kantor Pusat Jakarta/ })
      .click()
  }
  const sheet = page.getByRole('dialog', { name: 'Kantor Pusat Jakarta' })
  await expect(sheet.getByLabel(/^Lintang/)).toBeDisabled()
  await expect(sheet.getByRole('button', { name: 'Simpan' })).toHaveCount(0)
})

test('the form keeps working offline, without the map', async ({ page, context }) => {
  await page.goto('/df/settings/locations')
  await page.getByRole('button', { name: 'Tambah lokasi' }).click()
  const form = page.getByRole('dialog', { name: 'Tambah lokasi kerja' })
  await expect(form.locator('.leaflet-container')).toBeVisible()

  await context.setOffline(true)
  await expect(form.getByText('Peta tidak tersedia saat offline')).toBeVisible()
  await form.getByLabel(/^Lintang/).fill('-6.2')
  await expect(form.getByLabel(/^Lintang/)).toHaveValue('-6.2')
  await context.setOffline(false)
})

test('shows the empty state and no access', async ({ page, api }) => {
  api.workLocations.set(api.companies[2]?.id ?? '', [])
  await page.goto('/dft/settings/locations')
  await expect(page.getByText('Belum ada lokasi kerja')).toBeVisible()

  const member: MeResponse = {
    ...meFixtures.member,
    companies: meFixtures.member.companies.map((company) => ({ ...company, permissions: [] })),
  }
  api.me = member
  await page.goto('/df18/settings/locations')
  await expect(page.getByText('Tidak ada akses')).toBeVisible()
})

test('fills the address from the pin, or asks to type it', async ({ page, api }) => {
  await page.goto('/df/settings/locations')
  await page.getByRole('button', { name: 'Tambah lokasi' }).click()
  const form = page.getByRole('dialog', { name: 'Tambah lokasi kerja' })
  const fill = form.getByRole('button', { name: 'Isi alamat dari pin' })
  await expect(fill).toBeDisabled()

  await form.getByLabel(/^Lintang/).fill('-6.2088')
  await form.getByLabel(/^Bujur/).fill('106.8456')
  await fill.click()
  await expect(form.getByLabel(/^Alamat/)).toHaveValue(
    'Jl. Jend. Sudirman No. 5, Karet Tengsin, Tanah Abang, Jakarta Pusat',
  )
  const [asked] = api
    .requestsTo('POST', '/api/v1/geocoding/reverse')
    .map((entry) => entry.body as ReverseGeocodeRequest)
  expect(asked).toEqual({ latitude: -6.2088, longitude: 106.8456 })

  api.geocodingAvailable = false
  await fill.click()
  await expect(
    form.getByText('Alamat belum bisa dicari otomatis saat ini. Ketik alamatnya, ya.'),
  ).toBeVisible()
  await expectNoHorizontalOverflow(page)
})
