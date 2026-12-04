import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { employeeIds } from '../src/test/fixtures/employees'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

// LEV-08: HR leave administration, as Siti (HR Admin in DF).

function width(page: Page): number {
  return page.viewportSize()?.width ?? 0
}

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(results.violations.map((violation) => violation.id)).toEqual([])
}

test.beforeEach(({ api }) => {
  api.me = api.accounts['siti@example.test'] ?? null
})

test('Siti sees every balance in "Kelola" and exports the Saldo view as XLSX', async ({ page }) => {
  await page.goto('/df/leave')
  await page
    .getByRole('navigation', { name: 'Bagian cuti' })
    .getByRole('link', { name: 'Kelola' })
    .click()
  await expect(page).toHaveURL(/\/df\/leave\/manage/)
  const balances =
    width(page) >= 1024
      ? page.getByRole('table', { name: 'Saldo cuti pegawai' })
      : page.getByRole('list', { name: 'Saldo cuti pegawai' })
  await expect(balances).toContainText('Dewi Lestari')
  await expectNoHorizontalOverflow(page)
  await expectAccessible(page)

  const download = page.waitForEvent('download')
  if (width(page) >= 1024) {
    await page.getByRole('button', { name: /Ekspor/ }).click()
    await page.getByRole('menuitem', { name: 'Excel (XLSX)' }).click()
  } else {
    await page.getByRole('button', { name: 'Ekspor' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Excel (XLSX)' }).click()
  }
  expect((await download).suggestedFilename()).toBe('cuti-saldo-DF.xlsx')
})

test('Siti imports opening balances with one bad row', async ({ page }) => {
  await page.goto('/df/leave/manage/opening-import')
  await expect(page.getByRole('heading', { level: 1, name: 'Impor saldo awal' })).toBeVisible()
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Pilih file' }).click()
  await (await chooser).setFiles({
    name: 'saldo-awal.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      'nomor_pegawai,kode_cuti,saldo\nDF-001,ANNUAL,5\nDF-002,ANNUAL,3\nDF-999,ANNUAL,5\n',
    ),
  })
  await expect(page.getByText('2 baris siap · 1 baris bermasalah')).toBeVisible()
  await expect(page.getByText('Nomor pegawai: Pegawai tidak ditemukan')).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await page.getByRole('button', { name: 'Impor 2 baris' }).click()
  await expect(page.getByText('2 saldo awal tercatat. 1 baris dilewati.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Unduh laporan kesalahan' })).toBeVisible()
})

test("Siti adjusts Dewi's balance from her page", async ({ page, api }) => {
  await page.goto(`/df/leave/manage/employees/${employeeIds.dewi}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Dewi Lestari' })).toBeVisible()
  await page.getByRole('button', { name: 'Sesuaikan saldo' }).click()
  const sheet = page.getByRole('dialog', { name: 'Sesuaikan saldo' })
  await sheet.getByLabel(/Jumlah hari/).fill('2')
  await sheet.getByLabel(/Alasan/).selectOption('extra_grant')
  await sheet.getByLabel(/Catatan/).fill('Tambahan hak atas lembur akhir tahun.')
  await expect(sheet.getByText('Saldo setelahnya: 11 hari')).toBeVisible()
  await expectAccessible(page)
  await sheet.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByText('Saldo cuti Dewi Lestari diperbarui.')).toBeVisible()
  expect(api.leaveAdjustments.at(-1)?.body).toMatchObject({ days: 2, reasonCode: 'extra_grant' })
  await expect(page.getByRole('button', { name: /Cuti tahunan/ }).first()).toContainText(
    '9 hari tersedia',
  )
  await expectNoHorizontalOverflow(page)
})

test('Siti grants leave in bulk by the policy', async ({ page }) => {
  await page.goto('/df/leave/manage/bulk-grant')
  await page.getByRole('button', { name: 'Lanjut' }).click()
  await page.getByRole('button', { name: 'Lanjut' }).click()
  const preview =
    width(page) >= 1024
      ? page.getByRole('table', { name: 'Pratinjau pemberian' })
      : page.getByRole('list', { name: 'Pratinjau pemberian' })
  await expect(preview).toContainText('Masa kerja berakhir')
  await expect(preview).toContainText('+12 hari')
  await expectNoHorizontalOverflow(page)
  await page.getByRole('button', { name: 'Berikan hak cuti' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Berikan hak cuti' }).click()
  await expect(page.getByText(/pegawai diberi hak cuti, 1 dilewati\./).first()).toBeVisible()
})

test("Siti cancels Dewi's approved leave", async ({ page, api }) => {
  await page.goto('/df/leave/requests/01938000-0000-7000-8000-00000000b201')
  await page.getByRole('button', { name: 'Batalkan cuti' }).click()
  const sheet = page.getByRole('dialog', { name: 'Batalkan cuti ini?' })
  await sheet.getByLabel(/Alasan pembatalan/).fill('Tanggal dicatat salah.')
  await sheet.getByRole('button', { name: 'Batalkan cuti' }).click()
  await expect(page.getByText('Cuti dibatalkan.')).toBeVisible()
  expect(api.leaveRequests[0]?.detail.status).toBe('cancelled')
})

test('Siti records sick leave for Dewi, approved at once', async ({ page }) => {
  await page.goto('/df/leave/manage')
  if (width(page) >= 1024) {
    await page.getByRole('link', { name: 'Catat cuti pegawai' }).click()
  } else {
    await page.getByRole('button', { name: 'Tindakan lain' }).click()
    await page.getByRole('menuitem', { name: 'Catat cuti pegawai' }).click()
  }
  await expect(page.getByRole('heading', { level: 1, name: 'Catat cuti pegawai' })).toBeVisible()
  const employee = page.getByRole('group', { name: 'Pegawai' })
  await employee.getByRole('button', { name: 'Pilih pegawai' }).click()
  const picker = page.getByRole('dialog', { name: 'Pegawai' })
  await picker.getByLabel('Cari pegawai').fill('dewi')
  await picker.getByRole('button', { name: /Dewi Lestari/ }).click()
  await page.getByRole('button', { name: 'Pilih jenis cuti' }).click()
  await page
    .getByRole('dialog', { name: 'Pilih jenis cuti' })
    .getByRole('button', { name: /^Sakit/ })
    .click()
  await page.getByLabel('Mulai').fill('2026-12-01')
  await page.getByLabel('Selesai').fill('2026-12-01')
  await page.getByLabel('Alasan').fill('Demam tinggi.')
  await page.getByLabel(/Catatan HR/).fill('Dilaporkan atasan lewat telepon.')
  await expectNoHorizontalOverflow(page)
  await page.getByRole('button', { name: 'Catat cuti' }).click()
  await expect(page.getByText('Cuti Dewi Lestari tercatat.')).toBeVisible()
  await expect(page.getByRole('heading', { level: 1, name: 'Sakit' })).toBeVisible()
})
