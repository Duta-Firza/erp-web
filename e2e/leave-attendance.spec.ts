import AxeBuilder from '@axe-core/playwright'
import type { Locator, Page } from '@playwright/test'
import { dayLeaveFixture } from '../src/test/fixtures/attendance-days'
import { employeeIds } from '../src/test/fixtures/employees'
import { jakartaToday } from './support/mock-days'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

// ATT-13: approved leave in attendance. Dewi (DF) reports to Siti, who reports to Andi.

function width(page: Page): number {
  return page.viewportSize()?.width ?? 0
}

/** The first and last day of the month before today's, and its 10th and 11th. */
function lastMonth() {
  const [year = 2026, month = 1] = jakartaToday().split('-').map(Number)
  const first = new Date(Date.UTC(year, month - 2, 1))
  const prefix = first.toISOString().slice(0, 7)
  const last = new Date(Date.UTC(year, month - 1, 0)).toISOString().slice(0, 10)
  return { from: `${prefix}-01`, to: last, tenth: `${prefix}-10`, eleventh: `${prefix}-11` }
}

/**
 * WCAG AA, colour contrast included, in both themes. The theme is read at load, so the dark pass
 * saves the "Gelap" choice, reloads the page (its URL keeps what is open) and waits for `ready` again.
 */
async function expectAccessible(page: Page, ready: Locator) {
  for (const colorScheme of ['light', 'dark'] as const) {
    if (colorScheme === 'dark') {
      await page.evaluate(() => window.localStorage.setItem('erp.theme', 'dark'))
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      await page.goto(page.url())
      await expect(ready).toBeVisible()
    }
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
    expect(
      results.violations.map(
        (violation) =>
          `${colorScheme}: ${violation.id} ${violation.nodes.map((node) => node.target.join(' ')).join(', ')}`,
      ),
    ).toEqual([])
  }
}

test("Dewi's approved leave shows on the Today card, in her calendar and the day", async ({
  page,
  api,
}) => {
  api.me = api.accounts['dewi@example.test'] ?? null
  const today = jakartaToday()
  api.attendanceLeave.set(`${employeeIds.dewi}:${today}`, dayLeaveFixture())

  await page.goto('/df')
  const card = page.getByRole('region', { name: 'Hari ini' })
  await expect(
    card.getByText('Hari ini kamu cuti (Cuti tahunan). Absen tetap dicatat.'),
  ).toBeVisible()
  // The clock stays available, as on holidays.
  await expect(card.getByRole('button', { name: 'Absen Masuk' })).toBeEnabled()
  await expectNoHorizontalOverflow(page)

  await page.goto('/df/attendance')
  const summary = page.getByRole('list', { name: 'Ringkasan bulan ini' })
  await expect(summary.getByRole('listitem').filter({ hasText: 'Cuti' })).toContainText('1 hari')
  await expect(page.getByRole('list', { name: 'Keterangan warna' })).toContainText('½ cuti')
  await page
    .getByRole('list', { name: /^Kalender / })
    .getByRole('button', { name: /, Cuti, Cuti tahunan, hari ini$/ })
    .click()

  const detail =
    width(page) >= 768
      ? page.getByRole('complementary', { name: 'Detail hari' })
      : page.getByRole('dialog')
  const leave = detail.getByRole('region', { name: 'Cuti' })
  await expect(leave).toContainText('Cuti tahunan')
  await expectNoHorizontalOverflow(page)
  await expectAccessible(page, leave)

  await leave.getByRole('link', { name: 'Lihat pengajuan cuti' }).click()
  await expect(page).toHaveURL(/\/df\/leave\/requests\/01938000-0000-7000-8000-00000000b201$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Cuti tahunan' })).toBeVisible()
})

test('a half day of leave moves the start of the Today card schedule', async ({ page, api }) => {
  api.me = api.accounts['dewi@example.test'] ?? null
  api.attendanceLeave.set(
    `${employeeIds.dewi}:${jakartaToday()}`,
    dayLeaveFixture({ portion: 'first_half' }),
  )
  await page.goto('/df')
  const card = page.getByRole('region', { name: 'Hari ini' })
  await expect(card.getByText(/^Cuti setengah hari \(pagi\)\./)).toBeVisible()
  await expect(card.getByText('Cuti tahunan', { exact: true })).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await expectAccessible(page, card.getByText('Cuti tahunan', { exact: true }))
})

test('Andi sees who is on leave in his team, and a half day as "½ cuti"', async ({ page, api }) => {
  api.me = api.accounts['andi@example.test'] ?? null
  const today = jakartaToday()
  api.attendanceLeave.set(`${employeeIds.dewi}:${today}`, dayLeaveFixture())
  api.attendanceLeave.set(
    `${employeeIds.siti}:${today}`,
    dayLeaveFixture({ portion: 'second_half', leaveTypeName: 'Cuti alasan penting' }),
  )

  await page.goto('/df/attendance/team?scope=all')
  const onLeave = page.getByRole('button', { name: /^Cuti 1$/ })
  await expect(onLeave).toBeVisible()
  const people =
    width(page) >= 1024
      ? page.getByRole('table')
      : page.getByRole('list', { name: 'Orang dalam cakupan' })
  const dewi = (width(page) >= 1024 ? people.getByRole('row') : people.getByRole('listitem'))
    .filter({ hasText: 'Dewi Lestari' })
    .first()
  await expect(dewi).toContainText('Cuti tahunan')
  const siti = (width(page) >= 1024 ? people.getByRole('row') : people.getByRole('listitem'))
    .filter({ hasText: 'Siti Rahma' })
    .first()
  await expect(siti).toContainText('½ cuti')
  await expect(siti).toContainText('Cuti alasan penting · setengah hari (siang)')
  await expectNoHorizontalOverflow(page)
  await expectAccessible(page, siti.getByText('½ cuti'))

  await onLeave.click()
  await expect(page).toHaveURL(/status=onLeave/)
  await expect(people).toContainText('Dewi Lestari')
  await expect(people).not.toContainText('Siti Rahma')
})

test('the recap counts 1.5 days of leave for a full and a half day', async ({ page, api }) => {
  const month = lastMonth()
  api.attendanceLeave.set(`${employeeIds.dewi}:${month.tenth}`, dayLeaveFixture())
  api.attendanceLeave.set(
    `${employeeIds.dewi}:${month.eleventh}`,
    dayLeaveFixture({ portion: 'first_half' }),
  )

  await page.goto(`/df/attendance/reports?from=${month.from}&to=${month.to}&q=Dewi`)
  if (width(page) >= 1280) {
    const table = page.getByRole('table', { name: 'Rekap per pegawai' })
    const headers = table.getByRole('columnheader')
    await expect(headers.filter({ hasText: /^Cuti$/ })).toHaveCount(1)
    const names = await headers.allTextContents()
    const row = table.getByRole('row').filter({ hasText: 'Dewi Lestari' })
    await expect(row.getByRole('cell').nth(names.indexOf('Cuti'))).toHaveText('1,5')
  } else {
    const card = page
      .getByRole('list', { name: 'Rekap per pegawai' })
      .getByRole('listitem')
      .filter({ hasText: 'Dewi Lestari' })
    await expect(card).toContainText('Cuti1,5 hari')
  }
  await expectNoHorizontalOverflow(page)
})
