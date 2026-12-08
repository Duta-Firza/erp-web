import { leaveTypeIds } from '../src/test/fixtures/leave'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

// LEV-01 and LEV-02: leave types, their policies and the general leave settings.

test.beforeEach(({ api }) => {
  api.me = api.accounts['siti@example.test'] ?? null
})

test('an HR Admin verifies sick leave and makes the note required from 3 days', async ({
  page,
}) => {
  await page.goto('/df/settings/leave')
  await expect(page.getByRole('heading', { level: 1, name: 'Pengaturan cuti' })).toBeVisible()
  await expect(page.getByText('2 jenis cuti aktif belum diverifikasi.')).toBeVisible()
  await expectNoHorizontalOverflow(page)

  await page.getByRole('link', { name: /Sakit/ }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: 'Sakit' })).toBeVisible()
  await page.getByLabel('Wajib mulai (hari)').fill('3')
  await page.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByText('Jenis cuti sudah disimpan.')).toBeVisible()
  await expect(page.getByText('Lampiran wajib mulai 3 hari · boleh mundur 14 hari')).toBeVisible()

  await page.getByRole('button', { name: 'Tandai sudah diverifikasi' }).click()
  await expect(page.getByText('Jenis cuti ditandai sudah diverifikasi.')).toBeVisible()
  await expect(page.getByText(/^Diverifikasi/)).toBeVisible()
  await expectNoHorizontalOverflow(page)
})

test('annual leave keeps more carry-over', async ({ page, api }) => {
  await page.goto(`/df/settings/leave/${leaveTypeIds.annual}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Cuti tahunan' })).toBeVisible()
  await page.getByLabel('Batas sisa yang dibawa (hari)').fill('8')
  await page.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByText('Jenis cuti sudah disimpan.')).toBeVisible()
  const body = api.requestsTo('PATCH', `/api/v1/leave-types/${leaveTypeIds.annual}/policy`)[0]?.body
  expect(body).toEqual({ carryOverMaxDays: 8 })
})

test('an archived template comes back with "Pulihkan", and a new template is added', async ({
  page,
}) => {
  await page.goto('/df/settings/leave')
  await page.getByRole('button', { name: 'Tambah jenis cuti' }).click()
  await page.getByRole('button', { name: /Dari template/ }).click()
  const sheet = page.getByRole('dialog', { name: 'Dari template' })
  await sheet.getByRole('button', { name: 'Pulihkan Ibadah haji' }).click()
  await expect(page.getByText('Ibadah haji sudah dipulihkan.')).toBeVisible()
  await sheet.getByRole('button', { name: 'Tambah Kewajiban terhadap negara' }).click()
  await expect(page.getByText('Kewajiban terhadap negara sudah ditambahkan.')).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('link', { name: /Kewajiban terhadap negara/ })).toBeVisible()
})

test('a custom type is created with the policy defaults', async ({ page }) => {
  await page.goto('/df/settings/leave/new')
  await expect(page.getByRole('heading', { level: 1, name: 'Jenis cuti baru' })).toBeVisible()
  await page.getByLabel('Nama').fill('Cuti ulang tahun')
  await page.getByLabel('Kode').fill('birthday')
  await expect(page.getByLabel('Kode')).toHaveValue('BIRTHDAY')
  await page.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByText('Jenis cuti sudah dibuat.')).toBeVisible()
  await expect(page.getByRole('heading', { level: 1, name: 'Cuti ulang tahun' })).toBeVisible()
})

test('the general settings save the expiry warning', async ({ page }) => {
  await page.goto('/df/settings/leave/general')
  await expect(page.getByText(/Cuti bersama tidak memotong cuti tahunan/)).toBeVisible()
  await page.getByLabel(/Peringatan sisa cuti hangus/).fill('14')
  await page.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByText('Pengaturan cuti sudah disimpan.')).toBeVisible()
  await expectNoHorizontalOverflow(page)
})

test('HR runs the balance reconciliation', async ({ page, api }) => {
  await page.goto('/df/settings/leave')
  await page.getByRole('link', { name: /Rekonsiliasi saldo/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Rekonsiliasi saldo' })).toBeVisible()
  await expect(page.getByText('Saldo −1 hari di bawah batas minus 0 hari.')).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await page.getByRole('button', { name: 'Jalankan sekarang' }).click()
  await expect(page.getByText(/Rekonsiliasi sedang berjalan/)).toBeVisible()
  await expect(page.getByText('Semua saldo cocok')).toBeVisible()
  expect(api.requestsTo('POST', '/api/v1/leave/reconciliation/run')).toHaveLength(1)
})
