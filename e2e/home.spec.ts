import type { MockApi } from './support/api'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

// BRD-01 and BRD-02: BILO's greeting on Home, with one context line.

/** The greeting follows the device's clock, so any part of the day is fine here. */
function greeting(name: string): RegExp {
  return new RegExp(`^Selamat (pagi|siang|sore|malam), ${name}!$`)
}

function signInAs(api: MockApi, email: string) {
  api.me = api.accounts[email] ?? null
}

test('BILO greets Siti and points to the request waiting for her', async ({ page, api }) => {
  signInAs(api, 'siti@example.test')
  await page.goto('/df')
  await expect(page.getByRole('heading', { level: 1, name: 'Beranda' })).toBeVisible()
  await expect(page.getByText(greeting('Siti'))).toBeVisible()
  await expect(page.getByText('Ada 1 pengajuan yang menunggu persetujuanmu.')).toBeVisible()
  await expectNoHorizontalOverflow(page)

  await page.getByRole('link', { name: 'Buka Persetujuan' }).click()
  await expect(page).toHaveURL('/df/approvals')
  await expect(page.getByRole('heading', { level: 1, name: 'Persetujuan' })).toBeVisible()
})

test('with nothing to approve, BILO wishes Dewi a good day', async ({ page, api }) => {
  signInAs(api, 'dewi@example.test')
  await page.goto('/df')
  await expect(page.getByText(greeting('Dewi'))).toBeVisible()
  await expect(page.getByText('Semoga harimu lancar!')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Buka Persetujuan' })).toHaveCount(0)
  await expectNoHorizontalOverflow(page)
})
