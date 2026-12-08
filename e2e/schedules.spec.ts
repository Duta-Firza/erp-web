import type { Page } from '@playwright/test'
import type { AssignScheduleRequest, CreateWorkScheduleRequest } from '../src/api/generated/model'
import { employeeIds } from '../src/test/fixtures/employees'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

// ATT-02: work schedules, assignments and the employee's schedule.

function width(page: Page): number {
  return page.viewportSize()?.width ?? 0
}

/** Next Monday in Jakarta, `YYYY-MM-DD`. */
function nextMonday(): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date())
  const date = new Date(`${today}T00:00:00Z`)
  const days = (8 - date.getUTCDay()) % 7 || 7
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

test('HR creates a flexible schedule, assigns two employees and sees it on the employee', async ({
  page,
  api,
}) => {
  api.me = api.accounts['siti@example.test'] ?? null
  await page.goto('/df/settings/schedules')
  await expect(page.getByRole('heading', { level: 1, name: 'Jadwal kerja' })).toBeVisible()

  await page.getByRole('button', { name: 'Tambah jadwal' }).click()
  const form = page.getByRole('dialog', { name: 'Tambah jadwal kerja' })
  await form.getByLabel(/^Nama jadwal/).fill('Fleksibel Lapangan')
  await form.getByLabel(/^Kode/).fill('fld')
  await form
    .locator('label')
    .filter({ hasText: /^Fleksibel$/ })
    .click()
  await form.getByLabel('Jam kerja Jumat').fill('7,5')
  await expectNoHorizontalOverflow(page)
  await form.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByText('Fleksibel Lapangan sudah ditambahkan.')).toBeVisible()
  const [created] = api
    .requestsTo('POST', '/api/v1/work-schedules')
    .map((entry) => entry.body as CreateWorkScheduleRequest)
  expect(created).toMatchObject({ name: 'Fleksibel Lapangan', code: 'FLD', type: 'flexible' })
  expect(created?.days[5]).toEqual({ working: true, requiredMinutes: 450, latestStart: null })

  // Phones open the new schedule's page; larger screens show it beside the list.
  await expect(page.getByRole('heading', { name: 'Fleksibel Lapangan' })).toBeVisible()
  if (width(page) >= 1024) await page.getByRole('tab', { name: 'Pegawai' }).click()
  await page.getByRole('button', { name: 'Tetapkan ke pegawai' }).click()

  const picker = page.getByRole('dialog', { name: 'Tetapkan Fleksibel Lapangan' })
  await picker.getByRole('checkbox', { name: 'Pilih Andi Wijaya' }).check()
  await picker.getByRole('checkbox', { name: 'Pilih Dewi Lestari' }).check()
  await expect(picker.getByText('2 dipilih')).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await picker.getByRole('button', { name: 'Lanjut' }).click()

  const sheet = page.getByRole('dialog', { name: 'Mulai berlaku' })
  const monday = nextMonday()
  await sheet.getByLabel(/^Tanggal mulai/).fill(monday)
  await expect(sheet.getByText(/sudah lewat/)).toHaveCount(0)
  await sheet.getByRole('button', { name: 'Tetapkan' }).click()
  await expect(page.getByText(/2 pegawai memakai Fleksibel Lapangan mulai/)).toBeVisible()
  const [assigned] = api.requests
    .filter((entry) => entry.method === 'POST' && entry.path.endsWith('/assignments'))
    .map((entry) => entry.body as AssignScheduleRequest)
  expect(assigned).toEqual({
    employeeIds: [employeeIds.andi, employeeIds.dewi],
    effectiveFrom: monday,
  })

  await page.goto(`/df/people/${employeeIds.dewi}?tab=schedule`)
  await expect(page.getByRole('tab', { name: 'Jadwal kerja', selected: true })).toBeVisible()
  await expect(page.getByText('Fleksibel Kantor', { exact: true }).first()).toBeVisible()
  await expect(page.getByText(/: Fleksibel Lapangan$/)).toBeVisible()
  await expectNoHorizontalOverflow(page)
})

test('past dates warn, and skipped employees come with the reason', async ({ page }) => {
  await page.goto('/df/settings/schedules/01938000-0000-7000-8000-0000000050a3')
  await page.getByRole('button', { name: 'Tetapkan ke pegawai' }).click()
  const picker = page.getByRole('dialog', { name: 'Tetapkan Shift Gudang' })
  await picker.getByRole('checkbox', { name: 'Pilih Dewi Lestari' }).check()
  await picker.getByRole('checkbox', { name: 'Pilih Siti Rahma' }).check()
  await picker.getByRole('button', { name: 'Lanjut' }).click()

  const sheet = page.getByRole('dialog', { name: 'Mulai berlaku' })
  await sheet.getByLabel(/^Tanggal mulai/).fill('2024-01-08')
  await expect(sheet.getByText(/Tanggal ini sudah lewat/)).toBeVisible()
  await sheet.getByRole('button', { name: 'Tetapkan' }).click()

  const result = page.getByRole('dialog', { name: 'Sebagian pegawai belum ditetapkan' })
  await expect(result).toBeVisible()
  await expect(result.getByText('DF-003 · Tanggal mulai sebelum tanggal bergabung')).toBeVisible()
  await expectNoHorizontalOverflow(page)
})

test('a manager changes one employee schedule from the employee detail', async ({ page }) => {
  await page.goto(`/df/people/${employeeIds.siti}?tab=schedule`)
  await expect(page.getByText('Default: Reguler')).toBeVisible()
  await page.getByRole('button', { name: 'Ubah jadwal' }).click()
  const sheet = page.getByRole('dialog', { name: 'Ubah jadwal Siti Rahma' })
  await sheet.getByLabel(/^Jadwal/).selectOption({ label: 'Shift Gudang' })
  await sheet.getByLabel(/^Tanggal mulai/).fill(nextMonday())
  await sheet.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByText(/Jadwal diubah ke Shift Gudang mulai/)).toBeVisible()
  await expect(page.getByText(/: Shift Gudang$/)).toBeVisible()
})

test('making another schedule the default updates the company work week', async ({ page, api }) => {
  await page.goto('/df/settings/schedules/01938000-0000-7000-8000-0000000050a3')
  await page.getByRole('button', { name: 'Tindakan untuk Shift Gudang' }).click()
  await page.getByRole('menuitem', { name: 'Jadikan default' }).click()
  await expect(page.getByText('Shift Gudang sekarang jadwal default.')).toBeVisible()
  expect(api.companySettings.get('01938000-0000-7000-8000-0000000000d1')?.workWeek).toEqual([
    1, 2, 3, 4, 5, 6,
  ])
})
