import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { employeeIds } from '../src/test/fixtures/employees'
import { latestIncompleteDay } from './support/incomplete-day'
import { DEWI_CORRECTION_ID, recentWorkday, seedDewiCorrection } from './support/mock-corrections'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

// ATT-12: attendance corrections. Dewi (DF) asks; Siti, her manager and DF's HR Admin, approves,
// lists every correction and applies one directly.

function width(page: Page): number {
  return page.viewportSize()?.width ?? 0
}

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(results.violations.map((violation) => violation.id)).toEqual([])
}

/** The day's detail: a bottom sheet on phones, a side panel from 768 px. */
function dayDetail(page: Page) {
  return width(page) >= 768
    ? page.getByRole('complementary', { name: 'Detail hari' })
    : page.getByRole('dialog')
}

test('Dewi asks to change a clock-in, Siti approves it, and the day shows the correction', async ({
  page,
  api,
}) => {
  api.me = api.accounts['dewi@example.test'] ?? null
  const date = recentWorkday()
  await page.goto(`/df/attendance?month=${date.slice(0, 7)}&day=${date}`)
  await dayDetail(page).getByRole('link', { name: 'Ajukan koreksi' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Ajukan koreksi' })).toBeVisible()
  await expect(page).toHaveURL(new RegExp(`/df/attendance/corrections/new\\?date=${date}$`))

  await page.getByRole('button', { name: /^Ubah jam .* · Masuk$/ }).click()
  const sheet = page.getByRole('dialog', { name: 'Ubah jam masuk' })
  await sheet.getByLabel(/Jam/).fill('07:30')
  await sheet.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByText('Diubah ke 07:30')).toBeVisible()
  const result = page.getByRole(width(page) >= 1024 ? 'complementary' : 'region', {
    name: 'Hasil koreksi',
  })
  await expect(result.getByRole('region', { name: 'Setelah koreksi' })).toContainText('Baru')
  await expect(result.getByRole('region', { name: 'Setelah koreksi' })).toContainText('Dibatalkan')
  await page.getByLabel(/Alasan/).fill('Jam masuk tercatat salah karena sinyal lemah.')
  await expectNoHorizontalOverflow(page)
  await expectAccessible(page)
  await page.getByRole('button', { name: 'Kirim koreksi' }).click()

  await expect(page.getByText('Koreksi dikirim. Menunggu persetujuan Siti Rahma.')).toBeVisible()
  await expect(page.getByRole('heading', { level: 1, name: 'Koreksi absensi' })).toBeVisible()
  await expect(page.getByText('Menunggu', { exact: true }).first()).toBeVisible()
  await expect(page.getByText(/→ 07:30$/)).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await expectAccessible(page)

  // Siti approves it from the approval detail.
  const correction = api.corrections.at(-1)
  expect(correction?.approvalId).toBeTruthy()
  api.me = api.accounts['siti@example.test'] ?? null
  await page.goto(`/df/approvals/${correction?.approvalId}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Koreksi absensi' })).toBeVisible()
  await page.getByRole('button', { name: 'Setujui' }).first().click()
  await page
    .getByRole('dialog', { name: 'Setujui pengajuan?' })
    .getByRole('button', { name: 'Setujui' })
    .click()
  await expect(page.getByText('Pengajuan disetujui.')).toBeVisible()

  // Dewi sees the original clock-in struck through and the new one with its approver.
  api.me = api.accounts['dewi@example.test'] ?? null
  await page.goto(`/df/attendance?month=${date.slice(0, 7)}&day=${date}`)
  const events = dayDetail(page).getByRole('region', { name: 'Absen pada hari ini' })
  await expect(events.getByText('Dibatalkan lewat koreksi')).toBeVisible()
  await expect(events.getByText('Disetujui oleh Siti Rahma')).toBeVisible()
  await expect(events.getByText('Koreksi', { exact: true }).first()).toBeVisible()
  await expect(dayDetail(page).getByText('Hari ini sudah dikoreksi.')).toBeVisible()
  await expectNoHorizontalOverflow(page)
})

test('a correction waiting for approval shows on the day, and Dewi withdraws it', async ({
  page,
  api,
}) => {
  api.me = api.accounts['dewi@example.test'] ?? null
  const correction = seedDewiCorrection(api)
  await page.goto(`/df/attendance?month=${correction.date.slice(0, 7)}&day=${correction.date}`)
  await expect(dayDetail(page).getByText('Koreksi menunggu persetujuan')).toBeVisible()
  await expect(dayDetail(page).getByRole('link', { name: 'Ajukan koreksi' })).toHaveCount(0)
  await dayDetail(page).getByRole('link', { name: 'Lihat koreksi' }).click()

  await expect(page).toHaveURL(new RegExp(`/df/attendance/corrections/${DEWI_CORRECTION_ID}$`))
  await page.getByRole('button', { name: 'Batalkan pengajuan' }).click()
  await page
    .getByRole('alertdialog', { name: 'Batalkan pengajuan koreksi?' })
    .getByRole('button', { name: 'Batalkan pengajuan' })
    .click()
  await expect(page.getByText('Pengajuan koreksi dibatalkan.')).toBeVisible()
  await expect(page.getByText('Dibatalkan', { exact: true }).first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Batalkan pengajuan' })).toHaveCount(0)
})

test('the "Ajukan" sheet and the Today card open the correction form', async ({ page, api }) => {
  api.me = api.accounts['dewi@example.test'] ?? null
  const date = recentWorkday()
  api.incompleteDays = [date]
  await page.goto('/df')
  await page
    .getByRole('list', { name: 'Hari yang tidak lengkap' })
    .getByRole('link', { name: /Ajukan koreksi\.$/ })
    .click()
  await expect(page).toHaveURL(new RegExp(`/df/attendance/corrections/new\\?date=${date}$`))
  await expect(page.getByRole('region', { name: 'Absen pada hari ini' })).toBeVisible()

  await page.goto('/df/requests')
  await page.getByRole('button', { name: 'Ajukan' }).click()
  await page
    .getByRole('dialog', { name: 'Ajukan' })
    .getByRole('link', { name: /Koreksi absensi/ })
    .click()
  await expect(page.getByRole('heading', { level: 1, name: 'Ajukan koreksi' })).toBeVisible()
  await expect(page.getByText('Pilih tanggal yang ingin dikoreksi.')).toBeVisible()
  await page.getByLabel(/Tanggal/).fill(date)
  await expect(page.getByRole('region', { name: 'Absen pada hari ini' })).toBeVisible()
  await expectNoHorizontalOverflow(page)
})

test('Siti lists every correction and applies one directly as HR', async ({ page, api }) => {
  seedDewiCorrection(api)
  api.me = api.accounts['siti@example.test'] ?? null
  await page.goto('/df/attendance')
  await page
    .getByRole('navigation', { name: 'Bagian absensi' })
    .getByRole('link', { name: 'Koreksi' })
    .click()
  const rows =
    width(page) >= 1024
      ? page.getByRole('table', { name: 'Daftar koreksi' })
      : page.getByRole('list', { name: 'Daftar koreksi' })
  await expect(rows).toContainText('Dewi Lestari')
  await expect(rows).toContainText('→ 07:30')
  await expectNoHorizontalOverflow(page)
  await expectAccessible(page)
  await page.getByRole('button', { name: 'Disetujui' }).click()
  await expect(page.getByText('Belum ada koreksi pada periode ini.')).toBeVisible()

  // Directly from Dewi's incomplete day in the team view: HR is not bound by the window.
  const { date } = latestIncompleteDay()
  await page.goto(`/df/attendance/team/${employeeIds.dewi}?month=${date.slice(0, 7)}&day=${date}`)
  await dayDetail(page).getByRole('link', { name: 'Koreksi absensi' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Koreksi absensi' })).toBeVisible()
  await expect(page.getByText(/Koreksi untuk Dewi Lestari langsung diterapkan/)).toBeVisible()
  await page.getByRole('button', { name: 'Tambah absen pulang' }).click()
  const sheet = page.getByRole('dialog', { name: 'Tambah absen pulang' })
  await sheet.getByLabel(/Jam/).fill('18:00')
  await sheet.getByRole('button', { name: 'Simpan' }).click()
  await page.getByLabel(/Catatan HR/).fill('Dikonfirmasi atasan lewat telepon.')
  await expectNoHorizontalOverflow(page)
  await page.getByRole('button', { name: 'Terapkan koreksi' }).click()
  await expect(page.getByText('Koreksi absensi Dewi Lestari sudah diterapkan.')).toBeVisible()
  await expect(page).toHaveURL(new RegExp(`/df/attendance/team/${employeeIds.dewi}`))
  expect(api.corrections.at(-1)?.origin).toBe('hr')
})
