import type { Page } from '@playwright/test'
import type {
  CreateGroupHolidaysRequest,
  CreateHolidaysRequest,
  SetHolidayObservanceRequest,
} from '../src/api/generated/model'
import { currentYear } from '../src/test/fixtures/holidays'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

// ATT-01: the group calendar and each company's effective calendar.

function isDesktop(page: Page): boolean {
  return (page.viewportSize()?.width ?? 0) >= 1024
}

const year = currentYear()

test('the super admin adds a range of collective leave', async ({ page, api }) => {
  await page.goto('/group/holidays')
  await expect(page.getByRole('heading', { level: 1, name: 'Hari libur nasional' })).toBeVisible()
  await expect(page.getByText('Hari Kemerdekaan RI', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Tambah hari libur' }).click()
  const form = page.getByRole('dialog', { name: 'Tambah hari libur nasional' })
  await form.getByLabel(/^Nama hari libur/).fill('Cuti Bersama Idulfitri')
  await form.locator('label').filter({ hasText: 'Cuti bersama' }).click()
  await form.locator('label').filter({ hasText: 'Rentang tanggal' }).click()
  await form.getByLabel(/^Tanggal mulai/).fill(`${year}-03-09`)
  await form.getByLabel(/^Tanggal selesai/).fill(`${year}-03-13`)
  await expect(form.getByText(/^5 hari/)).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await form.getByRole('button', { name: 'Simpan' }).click()

  await expect(
    page.getByText('Cuti Bersama Idulfitri sudah ditambahkan untuk 5 tanggal.'),
  ).toBeVisible()
  const [created] = api
    .requestsTo('POST', '/api/v1/group/holidays')
    .map((entry) => entry.body as CreateGroupHolidaysRequest)
  expect(created).toEqual({
    name: 'Cuti Bersama Idulfitri',
    type: 'collective_leave',
    startDate: `${year}-03-09`,
    endDate: `${year}-03-13`,
  })
  if (isDesktop(page)) {
    await expect(page.getByRole('row', { name: /Cuti Bersama Idulfitri/ })).toHaveCount(5)
  } else {
    const march = page.getByRole('region', { name: new RegExp(`^Maret ${year}`) })
    await expect(march.getByRole('listitem')).toHaveCount(5)
  }
  await expectNoHorizontalOverflow(page)
})

test('a duplicate range is refused with the clashing dates', async ({ page }) => {
  await page.goto('/group/holidays')
  await page.getByRole('button', { name: 'Tambah hari libur' }).click()
  const form = page.getByRole('dialog', { name: 'Tambah hari libur nasional' })
  await form.getByLabel(/^Nama hari libur/).fill('Hari Raya Natal')
  await form.locator('label').filter({ hasText: 'Rentang tanggal' }).click()
  await form.getByLabel(/^Tanggal mulai/).fill(`${year}-12-24`)
  await form.getByLabel(/^Tanggal selesai/).fill(`${year}-12-26`)
  await form.getByRole('button', { name: 'Simpan' }).click()

  await expect(form.getByText(/Sudah ada hari libur dengan nama ini pada .*25 Des/)).toBeVisible()
})

test('a company admin works on a national holiday and adds a company holiday', async ({
  page,
  api,
}) => {
  api.me = api.accounts['siti@example.test'] ?? null
  await page.goto('/df/settings/holidays')
  await expect(page.getByRole('heading', { level: 1, name: 'Hari libur' })).toBeVisible()

  // The collective leave day is already a working day in DF, with its reason.
  await expect(page.getByText('Alasan tetap bekerja: Gudang tetap beroperasi')).toBeVisible()

  await page.getByRole('switch', { name: 'Diliburkan: Hari Kemerdekaan RI' }).click()
  const sheet = page.getByRole('dialog', { name: 'Tetap bekerja pada Hari Kemerdekaan RI?' })
  await sheet.getByLabel('Alasan (opsional)').fill('Proyek lapangan berjalan')
  await sheet.getByRole('button', { name: 'Tetap bekerja' }).click()
  await expect(page.getByText('Perusahaan tetap bekerja pada Hari Kemerdekaan RI.')).toBeVisible()
  await expect(
    page.getByRole('switch', { name: 'Diliburkan: Hari Kemerdekaan RI' }),
  ).not.toBeChecked()
  const [observance] = api.requests
    .filter((entry) => entry.method === 'PUT' && entry.path.endsWith('/observance'))
    .map((entry) => entry.body as SetHolidayObservanceRequest)
  expect(observance).toEqual({ observed: false, reason: 'Proyek lapangan berjalan' })

  await page.getByRole('button', { name: 'Tambah libur perusahaan' }).click()
  const form = page.getByRole('dialog', { name: 'Tambah libur perusahaan' })
  await form.getByLabel(/^Nama hari libur/).fill('Family Day')
  await form.getByLabel(/^Tanggal/).fill(`${year}-09-18`)
  await form.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByText('Family Day sudah ditambahkan.')).toBeVisible()
  const [created] = api
    .requestsTo('POST', '/api/v1/holidays')
    .map((entry) => entry.body as CreateHolidaysRequest)
  expect(created).toEqual({ name: 'Family Day', startDate: `${year}-09-18` })
  await expect(page.getByText('Family Day', { exact: true })).toBeVisible()
  await expectNoHorizontalOverflow(page)
})

test('a company holiday is archived and restored', async ({ page }) => {
  await page.goto('/df/settings/holidays')
  await page.getByRole('button', { name: 'Tindakan untuk Ulang Tahun Perusahaan' }).click()
  await page.getByRole('menuitem', { name: 'Arsipkan' }).click()
  await page
    .getByRole('alertdialog', { name: 'Arsipkan Ulang Tahun Perusahaan?' })
    .getByRole('button', { name: 'Arsipkan' })
    .click()
  await expect(page.getByText('Ulang Tahun Perusahaan sudah diarsipkan.')).toBeVisible()
  await expect(page.getByText('Ulang Tahun Perusahaan', { exact: true })).toHaveCount(0)

  await page.goto('/df/settings/holidays?status=all')
  await page.getByRole('button', { name: 'Tindakan untuk Ulang Tahun Perusahaan' }).click()
  await page.getByRole('menuitem', { name: 'Pulihkan' }).click()
  await expect(page.getByText('Ulang Tahun Perusahaan sudah dipulihkan.')).toBeVisible()
})

test('the year switcher shows next year', async ({ page }) => {
  await page.goto('/df/settings/holidays')
  await expect(page.getByRole('group', { name: 'Tahun kalender' })).toContainText(String(year))
  await page.getByRole('button', { name: 'Tahun berikutnya' }).click()
  await expect(page).toHaveURL(new RegExp(`year=${year + 1}`))
  await expect(page.getByRole('group', { name: 'Tahun kalender' })).toContainText(String(year + 1))
  await expect(page.getByText('Tahun Baru Masehi')).toBeVisible()
})
