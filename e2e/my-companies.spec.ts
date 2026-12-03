import type { Page } from '@playwright/test'
import { ids, meFixtures } from '../src/test/fixtures'
import { employeeIds } from '../src/test/fixtures/employees'
import { fieldProblem } from './support/mock-work-locations'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

// PPL-02: "Perusahaan saya", the default company and `/`.

function viewportWidth(page: Page): number {
  return page.viewportSize()?.width ?? 0
}

async function openSwitcher(page: Page) {
  const scope = viewportWidth(page) < 768 ? page.getByRole('banner') : page.locator('aside')
  await scope.getByRole('button', { name: /Ganti perusahaan/ }).click()
}

/** Siti: HR Admin with an employment in DF, Company Admin of DF18 (the development seed). */
function signInAsSiti(api: { me: unknown; accounts: Record<string, unknown> }) {
  api.me = api.accounts[meFixtures.companyAdmin.user.email]
}

test('a person with two companies makes one the main company, which a new device opens', async ({
  page,
  api,
  browser,
}) => {
  signInAsSiti(api)
  await page.goto('/df')
  await openSwitcher(page)
  await page.getByRole('link', { name: 'Perusahaan saya' }).click()
  await expect(page).toHaveURL('/account/companies')
  await expect(page.getByRole('heading', { level: 1, name: 'Perusahaan saya' })).toBeVisible()

  const list = page.getByRole('list', { name: 'Perusahaan Anda' })
  await expect(list.getByRole('listitem')).toHaveCount(2)
  const df = list.getByRole('listitem').filter({ hasText: 'Duta Firza' }).first()
  await expect(df.getByRole('heading', { name: 'Duta Firza' })).toBeVisible()
  await expect(df.getByText('DF-002')).toBeVisible()
  await expect(df.getByText('Aktif')).toBeVisible()
  const df18 = list.getByRole('listitem').filter({ hasText: 'Duta Firza 18' })
  await expect(df18.getByText('Admin Perusahaan')).toBeVisible()
  await expect(page.getByText('Utama', { exact: true })).toHaveCount(0)
  await expectNoHorizontalOverflow(page)

  await df18.getByRole('button', { name: 'Tindakan untuk Duta Firza 18' }).click()
  await page.getByRole('menuitem', { name: 'Jadikan perusahaan utama' }).click()
  await expect(page.getByText('Duta Firza 18 sekarang perusahaan utama Anda.')).toBeVisible()
  await expect(df18.getByText('Utama', { exact: true })).toBeVisible()
  expect(api.requestsTo('PUT', '/api/v1/me/default-company')[0]?.body).toEqual({
    companyId: ids.df18,
  })

  // "Buka" opens the company.
  await df.getByRole('link', { name: /Buka/ }).click()
  await expect(page).toHaveURL('/df')

  // A device that never opened a company goes to the main company, not the picker.
  const fresh = await browser.newContext({
    viewport: page.viewportSize(),
    baseURL: new URL(page.url()).origin,
    serviceWorkers: 'block',
  })
  await api.install(fresh)
  const other = await fresh.newPage()
  await other.goto('/')
  await expect(other).toHaveURL('/df18')
  await fresh.close()

  // On this device, the last used company still wins.
  await page.goto('/')
  await expect(page).toHaveURL('/df')
})

test('ended employments are in a collapsed history', async ({ page, api }) => {
  signInAsSiti(api)
  const siti = api.employees.get(ids.df)?.find((employee) => employee.id === employeeIds.siti)
  if (!siti) throw new Error('Siti is missing from the fixtures')
  api.employees.set(ids.df18, [
    ...(api.employees.get(ids.df18) ?? []),
    {
      ...siti,
      id: '01938000-0000-7000-8000-0000000040e1',
      employeeNo: 'DF18-OLD',
      status: 'ended',
      endDate: '2025-06-30',
      endReason: 'resigned',
    },
  ])
  await page.goto('/account/companies')

  const toggle = page.getByRole('button', { name: 'Riwayat (1)' })
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByText('DF18-OLD')).toBeHidden()
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByText(/DF18-OLD/)).toBeVisible()
  await expect(page.getByText('Berakhir 30 Jun 2025')).toBeVisible()
})

test('a company that can no longer be opened cannot become the main one', async ({ page, api }) => {
  signInAsSiti(api)
  api.on('PUT', '/api/v1/me/default-company', () =>
    fieldProblem('COMPANY_NOT_AVAILABLE', 'companyId'),
  )
  await page.goto('/account/companies')
  await page.getByRole('button', { name: 'Tindakan untuk Duta Firza 18' }).click()
  await page.getByRole('menuitem', { name: 'Jadikan perusahaan utama' }).click()
  await expect(page.getByText('Anda tidak dapat membuka perusahaan ini.')).toBeVisible()
})

test('a group admin sees every company, without an employment', async ({ page }) => {
  await page.goto('/account/companies')
  const list = page.getByRole('list', { name: 'Perusahaan Anda' })
  await expect(list.getByRole('listitem')).toHaveCount(3)
  await expect(
    list.getByText('Anda dapat membuka perusahaan ini sebagai admin grup.').first(),
  ).toBeVisible()
  if (viewportWidth(page) >= 1024) {
    await expect(
      page.getByRole('navigation', { name: 'Bagian akun' }).getByRole('link', {
        name: 'Perusahaan saya',
      }),
    ).toHaveAttribute('aria-current', 'page')
  }
})

test('a person without companies is told so', async ({ page, api }) => {
  api.me = meFixtures.employee
  await page.goto('/account/companies')
  await expect(page.getByText('Belum ada perusahaan')).toBeVisible()
})
