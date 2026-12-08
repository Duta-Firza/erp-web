import type { UpdateAttendancePolicyRequest } from '../src/api/generated/model'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

// ATT-03: the attendance policy.

test('an admin requires notes on flagged events and changes the flagged arrangements', async ({
  page,
  api,
}) => {
  api.me = api.accounts['siti@example.test'] ?? null
  await page.goto('/df18/settings/attendance')
  await expect(page.getByRole('heading', { level: 1, name: 'Kebijakan absensi' })).toBeVisible()

  await page.getByRole('switch', { name: 'Catatan wajib untuk absen yang ditandai' }).click()
  await page.locator('label').filter({ hasText: 'Lapangan' }).click()
  await page.locator('label').filter({ hasText: 'Kantor' }).click()
  await expectNoHorizontalOverflow(page)
  await page.getByRole('button', { name: 'Simpan' }).click()

  await expect(page.getByText(/Kebijakan absensi sudah disimpan/)).toBeVisible()
  const [saved] = api
    .requestsTo('PATCH', '/api/v1/attendance-policy')
    .map((entry) => entry.body as UpdateAttendancePolicyRequest)
  expect(saved).toEqual({ noteRequiredWhenFlagged: true, flaggedArrangements: ['field'] })

  await page.reload()
  await expect(
    page.getByRole('switch', { name: 'Catatan wajib untuk absen yang ditandai' }),
  ).toBeChecked()
  await expect(page.getByRole('checkbox', { name: 'Lapangan' })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: 'Kantor' })).not.toBeChecked()
})

test('no limit on early clock-in, and a shorter retention warns first', async ({ page, api }) => {
  await page.goto('/df/settings/attendance')
  await page.getByRole('switch', { name: 'Tanpa batas absen masuk lebih awal' }).click()
  await expect(page.getByLabel(/Absen masuk paling cepat/)).toHaveCount(0)
  await page.getByLabel(/Simpan data lokasi/).fill('180')
  await expect(page.getByText(/Masa simpan yang lebih pendek/)).toBeVisible()
  await page.getByRole('button', { name: 'Simpan' }).click()

  await expect(page.getByText(/Kebijakan absensi sudah disimpan/)).toBeVisible()
  const [saved] = api
    .requestsTo('PATCH', '/api/v1/attendance-policy')
    .map((entry) => entry.body as UpdateAttendancePolicyRequest)
  expect(saved).toEqual({ clockInEarlyMinutes: null, locationRetentionDays: 180 })
})

test('the calculation section moves the start date and recomputes days', async ({ page, api }) => {
  await page.goto('/df/settings/attendance')
  const section = page.getByRole('region', { name: 'Perhitungan' })
  await section.getByLabel('Mulai absensi').fill('2026-10-01')
  await page.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByText(/Kebijakan absensi sudah disimpan/)).toBeVisible()
  const [saved] = api
    .requestsTo('PATCH', '/api/v1/attendance-policy')
    .map((entry) => entry.body as UpdateAttendancePolicyRequest)
  expect(saved).toEqual({ attendanceStartDate: '2026-10-01' })

  await section.getByRole('button', { name: 'Hitung ulang absensi' }).click()
  const sheet = page.getByRole('dialog', { name: 'Hitung ulang absensi' })
  await sheet.getByLabel(/^Dari tanggal/).fill('2026-11-01')
  await sheet.getByLabel(/^Sampai tanggal/).fill('2026-11-30')
  await expect(sheet.getByText(/^30 hari/)).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await sheet.getByRole('button', { name: 'Hitung ulang' }).click()
  await expect(page.getByText(/Penghitungan ulang dimulai untuk \d+ pegawai/)).toBeVisible()
  expect(api.recomputes).toEqual([{ from: '2026-11-01', to: '2026-11-30' }])
})
