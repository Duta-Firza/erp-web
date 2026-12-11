import type { MeResponse } from '../src/api/generated/model'
import { meFixtures } from '../src/test/fixtures'
import { expect, test } from './support/test'

// ORG-07: company settings (work week, timezone, default language).

test('a company admin changes the work week and the timezone', async ({ page, api }) => {
  await page.goto('/df/settings/general')
  await expect(page.getByRole('heading', { level: 1, name: 'Pengaturan perusahaan' })).toBeVisible()
  const saturday = page.getByRole('checkbox', { name: 'Sabtu' })
  await expect(page.getByRole('checkbox', { name: 'Jumat' })).toBeChecked()
  await expect(saturday).not.toBeChecked()

  // The chips are 44 px touch targets below 1024 px.
  const chip = await page.locator('label').filter({ has: saturday }).boundingBox()
  expect(chip?.height ?? 0).toBeGreaterThanOrEqual(
    (page.viewportSize()?.width ?? 0) < 1024 ? 44 : 40,
  )

  await page.locator('label').filter({ has: saturday }).click()
  await expect(saturday).toBeChecked()
  await page.getByRole('combobox', { name: /^Zona waktu/ }).selectOption('Asia/Makassar')
  const save = page.getByRole('button', { name: 'Simpan' })
  await expect(save).toBeInViewport()
  await save.click()

  await expect(page.getByText('Sip, pengaturan perusahaan sudah disimpan.')).toBeVisible()
  expect(api.requestsTo('PATCH', '/api/v1/company-settings').map((entry) => entry.body)).toEqual([
    { workWeek: [1, 2, 3, 4, 5, 6], timezone: 'Asia/Makassar' },
  ])
  await expect(save).toBeDisabled()

  // The company profile follows the timezone (one source of truth).
  await page.goto('/df/settings/company')
  await expect(page.getByText(/WITA/).first()).toBeVisible()
})

test('an empty work week is refused before it reaches the API', async ({ page, api }) => {
  await page.goto('/df/settings/general')
  for (const day of ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat']) {
    await page
      .locator('label')
      .filter({ has: page.getByRole('checkbox', { name: day }) })
      .click()
  }
  await page.getByRole('button', { name: 'Simpan' }).click()

  await expect(page.getByText('Pilih minimal satu hari kerja.')).toBeVisible()
  expect(api.requestsTo('PATCH', '/api/v1/company-settings')).toEqual([])
})

test('an HR admin reads the settings without changing them', async ({ page, api }) => {
  api.me = meFixtures.companyAdmin
  await page.goto('/df/settings/general')

  await expect(
    page.getByText('Kamu bisa melihat pengaturan ini, tapi belum bisa mengubahnya.'),
  ).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Senin' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Simpan' })).toHaveCount(0)
})

test('a member without the permission sees no access and no menu entry', async ({ page, api }) => {
  const member: MeResponse = {
    ...meFixtures.member,
    companies: meFixtures.member.companies.map((company) => ({ ...company, permissions: [] })),
  }
  api.me = member
  await page.goto('/df18/settings/general')

  await expect(page.getByText('Tidak ada akses')).toBeVisible()
  await page.goto('/df18/more')
  // Wait for the page, or the count below would pass before it rendered.
  await expect(page.getByRole('heading', { level: 1, name: 'Lainnya' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Pengaturan notifikasi' })).toBeVisible()
  await expect(page.getByRole('link', { name: /^Pengaturan(?! notifikasi)/ })).toHaveCount(0)
})
