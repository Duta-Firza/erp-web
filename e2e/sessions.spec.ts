import type { Page } from '@playwright/test'
import { ids, userFixtures } from '../src/test/fixtures'
import { MOCK_PASSWORD, problemResponse } from './support/api'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

// IAM-04: own sessions and devices; group users, their sessions and the disable switch.

function viewportWidth(page: Page): number {
  return page.viewportSize()?.width ?? 0
}

test('a user signs out another device, then every other device', async ({ page, api }) => {
  await page.goto('/account')
  if (viewportWidth(page) < 1024) {
    await page.getByRole('link', { name: /^Perangkat & sesi/ }).click()
  } else {
    await page
      .getByRole('navigation', { name: 'Bagian akun' })
      .getByRole('link', { name: 'Perangkat & sesi' })
      .click()
  }
  await expect(page).toHaveURL('/account/sessions')
  await expect(page.getByRole('heading', { level: 1, name: 'Perangkat & sesi' })).toBeVisible()

  const list = page.getByRole('list', { name: 'Sesi aktif' })
  await expect(list.getByRole('listitem')).toHaveCount(3)
  const current = list.getByRole('listitem').filter({ hasText: 'Perangkat ini' })
  await expect(current).toContainText('Chrome · macOS')
  await expect(current).toContainText('IP 203.0.113.10')
  // The current session is signed out with the normal sign-out, not here.
  await expect(current.getByRole('button')).toHaveCount(0)
  await expect(list.getByRole('listitem').nth(2)).toContainText('Perangkat tidak dikenal')
  await expectNoHorizontalOverflow(page)

  await list.getByRole('button', { name: 'Keluar Safari · iOS' }).click()
  const confirm = page.getByRole('alertdialog', { name: 'Keluarkan perangkat ini?' })
  await expect(confirm).toContainText('Safari · iOS akan dikeluarkan')
  await confirm.getByRole('button', { name: 'Keluar' }).click()
  await expect(page.getByText('Safari · iOS sudah dikeluarkan.')).toBeVisible()
  await expect(list.getByRole('listitem')).toHaveCount(2)
  expect(
    api.requestsTo('POST', '/api/v1/me/sessions/01938000-0000-7000-8000-00000000c002/revoke'),
  ).toHaveLength(1)

  const others = page.getByRole('button', { name: 'Keluar dari semua perangkat lain' })
  if (viewportWidth(page) < 768) await expect(others).toBeInViewport()
  await others.click()
  await page
    .getByRole('alertdialog', { name: 'Keluar dari semua perangkat lain?' })
    .getByRole('button', { name: 'Keluar dari semua perangkat lain' })
    .click()
  await expect(page.getByText('1 perangkat lain sudah dikeluarkan.')).toBeVisible()
  await expect(list.getByRole('listitem')).toHaveCount(1)
  await expect(page.getByText('Akunmu hanya masuk di perangkat ini. Semuanya aman.')).toBeVisible()
  await expect(others).toBeHidden()
})

test('a device signed out elsewhere lands on the login page with a notice', async ({
  page,
  api,
}) => {
  await page.goto('/account/sessions')
  await expect(page.getByRole('list', { name: 'Sesi aktif' })).toBeVisible()

  // Another device revoked this session: its next request answers 401.
  api.signOut()
  await page.goto('/account/companies')
  await expect(page).toHaveURL(/\/login\?redirect=/)
  await expect(page.getByRole('heading', { level: 1, name: 'Masuk' })).toBeVisible()
})

test('a session revoked while the page is open sends the user to sign in', async ({
  page,
  api,
}) => {
  await page.goto('/account/sessions')
  await expect(page.getByRole('list', { name: 'Sesi aktif' })).toBeVisible()
  api.signOut()
  // Any API call now answers 401: here, signing another device out.
  await page.getByRole('button', { name: 'Keluar Safari · iOS' }).click()
  await page
    .getByRole('alertdialog', { name: 'Keluarkan perangkat ini?' })
    .getByRole('button', { name: 'Keluar' })
    .click()
  await expect(page).toHaveURL(/\/login\?redirect=%2Faccount%2Fsessions/)
  await expect(
    page.getByText('Sesimu sudah berakhir. Masuk lagi untuk melanjutkan, ya.').first(),
  ).toBeVisible()
})

test('a super admin disables an account, which can no longer sign in, then enables it', async ({
  page,
  api,
}) => {
  api.userSessions.set(userFixtures.member.id, [
    {
      id: '01938000-0000-7000-8000-00000000c101',
      device: { label: 'Chrome · Android', browser: 'Chrome', os: 'Android', kind: 'mobile' },
      ip: '198.51.100.7',
      createdAt: '2026-12-01T01:00:00Z',
      lastSeenAt: '2026-12-02T01:00:00Z',
    },
  ])
  await page.goto('/group')
  if (viewportWidth(page) >= 768) {
    await page
      .getByRole('navigation', { name: 'Navigasi utama' })
      .getByRole('link', { name: 'Pengguna' })
      .click()
  } else {
    await page.goto('/group/users')
  }
  await expect(page.getByRole('heading', { level: 1, name: 'Pengguna' })).toBeVisible()

  await page.getByRole('searchbox').fill('rina')
  await expect(page.getByText('Budi Santoso')).toBeHidden()
  if (viewportWidth(page) >= 1024) {
    await page.getByRole('link', { name: 'Rina Wulandari' }).click()
    await expect(page.getByRole('complementary', { name: 'Detail pengguna' })).toBeVisible()
  } else {
    await page.getByRole('link', { name: /Rina Wulandari/ }).click()
    await expect(page).toHaveURL(`/group/users/${userFixtures.member.id}`)
    await expect(page.getByRole('heading', { level: 1, name: 'Rina Wulandari' })).toBeVisible()
  }
  await expect(page.getByText('Chrome · Android')).toBeVisible()
  await expect(page.getByText('DF18 · Duta Firza 18')).toBeVisible()
  await expectNoHorizontalOverflow(page)

  // On phones the actions are in a bottom sheet.
  const openActions = async () => {
    if (viewportWidth(page) < 768) await page.getByRole('button', { name: 'Kelola akun' }).click()
  }
  await openActions()
  await page.getByRole('button', { name: 'Nonaktifkan akun' }).click()
  const confirm = page.getByRole('alertdialog', { name: 'Nonaktifkan akun Rina Wulandari?' })
  await confirm.getByRole('button', { name: 'Nonaktifkan akun' }).click()
  await expect(page.getByText('Akun Rina Wulandari dinonaktifkan.')).toBeVisible()
  await expect(page.getByText('Nonaktif', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('Tidak ada sesi aktif.')).toBeVisible()
  expect(
    api.requestsTo('POST', `/api/v1/group/users/${userFixtures.member.id}/disable`),
  ).toHaveLength(1)

  // The person cannot sign in any more.
  const other = await page
    .context()
    .browser()
    ?.newContext({
      viewport: page.viewportSize(),
      baseURL: new URL(page.url()).origin,
      serviceWorkers: 'block',
    })
  if (!other) throw new Error('No browser')
  const savedMe = api.me
  await api.install(other)
  const rina = await other.newPage()
  api.signOut()
  await rina.goto('/login')
  await rina.getByLabel('Email').fill(userFixtures.member.email)
  await rina.getByLabel(/^Kata sandi/).fill(MOCK_PASSWORD)
  await rina.getByRole('button', { name: 'Masuk', exact: true }).click()
  await expect(rina.getByRole('alert')).toBeVisible()
  await expect(rina).toHaveURL('/login')
  await other.close()
  api.me = savedMe

  await openActions()
  await page.getByRole('button', { name: 'Aktifkan akun' }).click()
  await page
    .getByRole('alertdialog', { name: 'Aktifkan kembali akun Rina Wulandari?' })
    .getByRole('button', { name: 'Aktifkan akun' })
    .click()
  await expect(page.getByText('Akun Rina Wulandari aktif kembali.')).toBeVisible()
})

test('a super admin cannot disable themselves, and the last super admin is protected', async ({
  page,
  api,
}) => {
  await page.goto(`/group/users/${userFixtures.superAdmin.id}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Admin Grup' })).toBeVisible()
  if (viewportWidth(page) < 768) await page.getByRole('button', { name: 'Kelola akun' }).click()
  await expect(page.getByRole('button', { name: 'Keluarkan dari semua sesi' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Nonaktifkan akun' })).toHaveCount(0)
  await page.keyboard.press('Escape')

  api.on('POST', '/api/v1/group/users/:id/disable', () => problemResponse(422, 'LAST_SUPER_ADMIN'))
  await page.goto(`/group/users/${userFixtures.companyAdmin.id}`)
  if (viewportWidth(page) < 768) await page.getByRole('button', { name: 'Kelola akun' }).click()
  await page.getByRole('button', { name: 'Nonaktifkan akun' }).click()
  await page
    .getByRole('alertdialog', { name: 'Nonaktifkan akun Siti Rahma?' })
    .getByRole('button', { name: 'Nonaktifkan akun' })
    .click()
  await expect(
    page.getByText('Ini Super Admin Grup aktif terakhir.', { exact: false }),
  ).toBeVisible()
})

test('the status filter lists disabled accounts', async ({ page, api }) => {
  const index = api.users.findIndex((user) => user.id === userFixtures.employee.id)
  const budi = api.users[index]
  if (budi) api.users[index] = { ...budi, status: 'disabled' }
  await page.goto('/group/users?status=disabled')
  const main = page.getByRole('main')
  await expect(main.getByText('Budi Santoso')).toBeVisible()
  await expect(main.getByText('Admin Grup')).toBeHidden()
})

test('a disabled account shows as "Nonaktif" to HR, without invitation actions', async ({
  page,
  api,
}) => {
  const employee = api.employees
    .get(ids.df)
    ?.find((candidate) => candidate.person.fullName === 'Dewi Lestari')
  if (!employee) throw new Error('Dewi is missing from the fixtures')
  employee.accountStatus = 'disabled'
  employee.person = { ...employee.person, accountStatus: 'disabled' }

  await page.goto('/df/people?account=disabled')
  await expect(page.getByText('Dewi Lestari')).toBeVisible()
  await expect(page.locator('[data-status]').filter({ hasText: 'Nonaktif' }).first()).toBeVisible()
  await page.goto(`/df/people/${employee.id}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Dewi Lestari' })).toBeVisible()
  await expect(page.getByText(/dinonaktifkan oleh Super Admin Grup/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Kirim undangan' })).toHaveCount(0)
})
