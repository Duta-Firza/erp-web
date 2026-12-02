import type { Page } from '@playwright/test'
import { superAdminAssignment, userFixtures } from '../src/test/fixtures'
import { expect, test } from './support/test'

// IAM-05: the group admins page.

function viewportWidth(page: Page): number {
  return page.viewportSize()?.width ?? 0
}

test('/group opens the group admins page for a super admin', async ({ page }) => {
  await page.goto('/group')
  await expect(page).toHaveURL('/group/admins')
  await expect(page.getByRole('heading', { level: 1, name: 'Admin grup' })).toBeVisible()
})

test('a super admin adds another super admin and removes them again', async ({ page, api }) => {
  await page.goto('/group/admins')
  await expect(page.getByText('Admin Grup (Anda)')).toBeVisible()
  // The only super admin cannot be removed.
  await expect(page.getByRole('button', { name: /Cabut peran/ })).toHaveCount(0)

  await page.getByRole('button', { name: 'Tambah admin' }).click()
  const dialog = page.getByRole('dialog', { name: 'Tambah Super Admin Grup' })
  await expect(dialog).toBeVisible()
  if (viewportWidth(page) < 768) {
    // A bottom sheet on mobile.
    await page.waitForTimeout(300)
    const box = await dialog.boundingBox()
    expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBe(page.viewportSize()?.height)
  }
  await dialog.getByLabel('Cari pengguna').fill('siti')
  await dialog.getByRole('button', { name: /Siti Rahma/ }).click()

  await expect(page.getByText('Siti Rahma sekarang Super Admin Grup.')).toBeVisible()
  await expect(dialog).toBeHidden()
  expect(api.groupAdmins.map((item) => item.user.email)).toEqual([
    'admin@example.test',
    'siti@example.test',
  ])

  await page.getByRole('button', { name: 'Cabut peran dari Siti Rahma' }).click()
  const confirm = page.getByRole('alertdialog', { name: 'Cabut peran Super Admin Grup?' })
  await confirm.getByRole('button', { name: 'Cabut peran' }).click()

  await expect(page.getByText('Peran Super Admin Grup dicabut dari Siti Rahma.')).toBeVisible()
  await expect(page.getByText('siti@example.test')).toHaveCount(0)
})

test('explains why the last super admin cannot be removed', async ({ page, api }) => {
  api.groupAdmins = [
    superAdminAssignment(userFixtures.superAdmin, 'ga-1'),
    superAdminAssignment(userFixtures.companyAdmin, 'ga-2'),
  ]
  // Someone else removed the other admin meanwhile: the API refuses.
  api.on('DELETE', '/api/v1/group/role-assignments/:id', () => ({
    status: 409,
    json: {
      type: '/problems/last-super-admin',
      title: 'Conflict',
      status: 409,
      code: 'LAST_SUPER_ADMIN',
      detail: 'The last Group Super Admin cannot be removed.',
      instance: '/api/v1/group/role-assignments/ga-2',
      requestId: 'e2e',
    },
  }))
  await page.goto('/group/admins')

  await page.getByRole('button', { name: 'Cabut peran dari Siti Rahma' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cabut peran' }).click()

  await expect(
    page.getByText(
      'Super Admin Grup terakhir tidak dapat dicabut. Tambahkan admin lain terlebih dahulu.',
    ),
  ).toBeVisible()
})
