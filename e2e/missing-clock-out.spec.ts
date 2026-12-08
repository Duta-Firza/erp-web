import type { Page } from '@playwright/test'
import type { HrClockOutRequest, UpdateAttendancePolicyRequest } from '../src/api/generated/model'
import { latestIncompleteDay } from './support/incomplete-day'
import { jakartaToday } from './support/mock-days'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

// ATT-11: missing clock-outs: the Today notice, HR's clock-out and the reminder setting.

function wide(page: Page, from: number): boolean {
  return (page.viewportSize()?.width ?? 0) >= from
}

test('the Today card lists an incomplete day and links to its correction', async ({
  page,
  api,
}) => {
  const { date, month } = latestIncompleteDay()
  const dewi = api.accounts['dewi@example.test'] ?? null
  api.me = dewi
  api.incompleteDays = [date]
  await page.goto('/df')
  const notice = page.getByRole('list', { name: 'Hari yang tidak lengkap' }).getByRole('link')
  // ATT-12: an employee who may ask for corrections goes to the form.
  await expect(notice).toContainText('tidak lengkap: tidak ada absen pulang. Ajukan koreksi.')
  await expectNoHorizontalOverflow(page)
  await notice.click()
  await expect(page).toHaveURL(new RegExp(`/df/attendance/corrections/new\\?date=${date}$`))

  // Without that permission the notice opens the day and says to contact HR.
  api.me = dewi && {
    ...dewi,
    companies: dewi.companies.map((company) => ({
      ...company,
      permissions: company.permissions.filter(
        (permission) => permission !== 'attendance.correction.create',
      ),
    })),
  }
  await page.goto('/df')
  await expect(notice).toContainText('tidak lengkap: tidak ada absen pulang. Hubungi HR.')
  await notice.click()
  await expect(page).toHaveURL(new RegExp(`/df/attendance\\?month=${month}&day=${date}`))
})

test('an HR Admin records a clock-out and the employee sees "Dicatat oleh HR"', async ({
  page,
  api,
}) => {
  const { date, month, from, to } = latestIncompleteDay()
  await page.goto(
    `/df/attendance/reports?view=daily&from=${from}&to=${to}&status=incomplete&q=Dewi`,
  )
  const daily = wide(page, 1024)
    ? page.getByRole('table', { name: 'Absensi harian' })
    : page.getByRole('list', { name: 'Absensi harian' })
  await daily.getByRole('button', { name: 'Catat absen pulang' }).first().click()

  const sheet = page.getByRole('dialog', { name: 'Catat absen pulang' })
  await expect(sheet).toContainText('Dewi Lestari')
  await sheet.getByLabel(/^Jam pulang/).fill('17:30')
  await sheet.getByLabel(/^Alasan/).fill('Lupa absen pulang, dikonfirmasi atasan')
  await expectNoHorizontalOverflow(page)
  await sheet.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByText('Absen pulang Dewi Lestari sudah dicatat.')).toBeVisible()
  const [sent] = api
    .requestsTo(
      'POST',
      `/api/v1/attendance/employees/01938000-0000-7000-8000-0000000040a3/days/${date}/clock-out`,
    )
    .map((entry) => entry.body as HrClockOutRequest)
  expect(sent).toEqual({ time: '17:30', reason: 'Lupa absen pulang, dikonfirmasi atasan' })

  api.me = api.accounts['dewi@example.test'] ?? null
  await page.goto(`/df/attendance?month=${month}&day=${date}`)
  const detail = wide(page, 768)
    ? page.getByRole('complementary', { name: 'Detail hari' })
    : page.getByRole('dialog')
  await expect(detail.getByText('Dicatat oleh HR')).toBeVisible()
  await expect(detail.getByText('Alasan: Lupa absen pulang, dikonfirmasi atasan')).toBeVisible()
  await expect(detail.getByText('Hadir', { exact: true })).toBeVisible()
  expect(jakartaToday() > date).toBe(true)
})

test('an admin turns the clock-out reminder off', async ({ page, api }) => {
  await page.goto('/df/settings/attendance')
  const reminder = page.getByRole('switch', { name: 'Pengingat absen pulang' })
  await expect(reminder).toBeChecked()
  await expect(page.getByLabel(/Kirim setelah/)).toHaveValue('60')
  await reminder.click()
  await expect(page.getByLabel(/Kirim setelah/)).toHaveCount(0)
  await expectNoHorizontalOverflow(page)
  await page.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByText(/Kebijakan absensi sudah disimpan/)).toBeVisible()
  const [saved] = api
    .requestsTo('PATCH', '/api/v1/attendance-policy')
    .map((entry) => entry.body as UpdateAttendancePolicyRequest)
  expect(saved).toEqual({ clockOutReminderMinutes: null })
})
