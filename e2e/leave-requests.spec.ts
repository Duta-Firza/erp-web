import type { Page } from '@playwright/test'
import { problem } from '../src/test/fixtures'
import { dewiAccount } from '../src/test/fixtures/employees'
import { LOGO_PNG } from './support/mock-files'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

// LEV-04 and LEV-05: the leave request form, the leave detail, withdrawal and cancellation.

test.beforeEach(({ api }) => {
  api.me = api.accounts[dewiAccount.user.email] ?? null
})

async function chooseType(page: Page, name: string) {
  await page.getByRole('button', { name: 'Pilih jenis cuti' }).click()
  await page
    .getByRole('dialog', { name: 'Pilih jenis cuti' })
    .getByRole('button', { name: new RegExp(`^${name}`) })
    .click()
}

test('Dewi requests 3 days across a holiday and a weekend, and sees the days and the balance', async ({
  page,
  api,
}) => {
  await page.goto('/df/requests')
  await page.getByRole('button', { name: 'Ajukan' }).click()
  await page.getByRole('dialog', { name: 'Ajukan' }).getByRole('link', { name: /Cuti/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Ajukan cuti' })).toBeVisible()

  await chooseType(page, 'Cuti tahunan')
  await page.getByLabel('Mulai').fill('2026-12-23')
  await page.getByLabel('Selesai').fill('2026-12-28')
  const summary = page.getByText(/^3 hari kerja · /).filter({ visible: true })
  await expect(summary).toContainText('25 Des (Natal)')
  await expect(
    page.getByText('Tersedia 7 hari → sisa 4 hari').filter({ visible: true }),
  ).toBeVisible()
  await expectNoHorizontalOverflow(page)

  await page.getByLabel('Alasan').fill('Liburan akhir tahun bersama keluarga.')
  await page.getByRole('button', { name: 'Kirim pengajuan' }).click()
  await expect(
    page.getByText('Sip! Pengajuan cuti berhasil dikirim. Menunggu persetujuan Siti Rahma.'),
  ).toBeVisible()
  await expect(page.getByRole('heading', { level: 1, name: 'Cuti tahunan' })).toBeVisible()
  await expect(page.getByText('Menunggu', { exact: true }).first()).toBeVisible()
  const sent = api.requestsTo('POST', '/api/v1/leave-requests')[0]
  expect(sent?.body).toMatchObject({ startDate: '2026-12-23', endDate: '2026-12-28' })
})

test('a half day counts 0,5', async ({ page }) => {
  await page.goto('/df/leave/requests/new')
  await chooseType(page, 'Cuti tahunan')
  await page.getByLabel('Mulai').fill('2026-12-22')
  await page.getByRole('switch', { name: 'Setengah hari' }).click()
  await page.locator('label').filter({ hasText: 'Siang' }).click()
  await expect(page.getByText(/^0,5 hari kerja/).filter({ visible: true })).toBeVisible()
  await expect(
    page.getByText('Tersedia 7 hari → sisa 6,5 hari').filter({ visible: true }),
  ).toBeVisible()
})

test("two days of sick leave need a photo of the doctor's note", async ({ page, api }) => {
  await page.goto('/df/leave/requests/new')
  await chooseType(page, 'Sakit')
  await page.getByLabel('Mulai').fill('2026-12-01')
  await page.getByLabel('Selesai').fill('2026-12-02')
  await expect(page.getByText('Lampiran wajib untuk pengajuan ini.').first()).toBeVisible()
  await page.getByLabel('Alasan').fill('Demam tinggi.')
  await expect(page.getByRole('button', { name: 'Kirim pengajuan' })).toBeDisabled()
  await page.locator('input[type="file"]').setInputFiles({
    name: 'surat-dokter.png',
    mimeType: 'image/png',
    buffer: LOGO_PNG,
  })
  await expect(page.getByText('surat-dokter.png')).toBeVisible()
  await page.getByRole('button', { name: 'Kirim pengajuan' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Sakit' })).toBeVisible()
  const sent = api.requestsTo('POST', '/api/v1/leave-requests')[0]?.body as {
    attachmentFileId: string | null
  }
  expect(sent.attachmentFileId).toBeTruthy()
})

test('an overlap with another request is explained', async ({ page, api }) => {
  api.leaveSubmitResponder = () => ({
    status: 409,
    json: { ...problem(409, 'LEAVE_OVERLAP'), conflicts: [] },
  })
  await page.goto('/df/leave/requests/new')
  await chooseType(page, 'Cuti tahunan')
  await page.getByLabel('Mulai').fill('2026-12-14')
  await page.getByLabel('Alasan').fill('Keperluan keluarga.')
  await page.getByRole('button', { name: 'Kirim pengajuan' }).click()
  await expect(page.getByText('Sebagian tanggal sudah dipakai pengajuan cuti lain.')).toBeVisible()
})

test('Dewi withdraws a pending request', async ({ page }) => {
  await page.goto('/df/leave/requests/new')
  await chooseType(page, 'Menikah')
  await page.getByLabel('Mulai').fill('2026-12-21')
  await page.getByLabel('Alasan').fill('Pernikahan saya.')
  await page.getByRole('button', { name: 'Kirim pengajuan' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Menikah' })).toBeVisible()
  await page.getByRole('button', { name: 'Batalkan pengajuan' }).click()
  await page
    .getByRole('alertdialog', { name: 'Batalkan pengajuan cuti?' })
    .getByRole('button', { name: 'Batalkan pengajuan' })
    .click()
  await expect(page.getByText('Pengajuan cuti sudah dibatalkan.')).toBeVisible()
  await expect(page.getByText('Dibatalkan olehmu.')).toBeVisible()
})

test('Dewi asks to cancel an approved leave', async ({ page }) => {
  await page.goto('/df/leave/requests/01938000-0000-7000-8000-00000000b201')
  await expect(page.getByRole('heading', { level: 1, name: 'Cuti tahunan' })).toBeVisible()
  await expect(page.getByText('Saldo: −2 hari dari Cuti tahunan 2026')).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await page.getByRole('button', { name: 'Ajukan pembatalan' }).click()
  const sheet = page.getByRole('dialog', { name: 'Ajukan pembatalan cuti' })
  await expect(sheet).toContainText('2 hari dikembalikan ke saldo kalau disetujui.')
  await sheet.getByLabel(/Alasan/).fill('Rencana berubah.')
  await sheet.getByRole('button', { name: 'Kirim' }).click()
  await expect(page.getByText('Permintaan pembatalan sudah dikirim.')).toBeVisible()
  await expect(page.getByText('Pembatalan menunggu persetujuan')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Tarik permintaan pembatalan' })).toBeVisible()
})
