import type { Page } from '@playwright/test'
import { ids, meFixtures } from '../src/test/fixtures'
import { dewiAccount, employeeIds } from '../src/test/fixtures/employees'
import type { MockApi } from './support/api'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

// PPL-03: the employee directory, profiles and "Tim saya".

function viewportWidth(page: Page): number {
  return page.viewportSize()?.width ?? 0
}

function signInAs(api: MockApi, email: string) {
  api.me = api.accounts[email] ?? null
}

/** The open profile: its own page on phones, the panel beside the list from 768 px. */
function profileOf(page: Page) {
  return viewportWidth(page) < 768
    ? page.getByRole('main')
    : page.getByRole('complementary', { name: 'Profil' })
}

test('an employee finds a colleague and opens their profile', async ({ page, api }) => {
  signInAs(api, dewiAccount.user.email)
  await page.goto('/df')
  if (viewportWidth(page) < 768) {
    await page
      .getByRole('navigation', { name: 'Navigasi utama' })
      .getByRole('link', { name: 'Lainnya' })
      .click()
    await page.getByRole('link', { name: /^Direktori/ }).click()
  } else {
    if (viewportWidth(page) < 1024) await page.getByRole('button', { name: 'Perluas menu' }).click()
    await page
      .getByRole('navigation', { name: 'Navigasi utama' })
      .getByRole('link', { name: 'Direktori' })
      .click()
  }
  await expect(page).toHaveURL('/df/directory')
  await expect(page.getByRole('heading', { level: 1, name: 'Direktori' })).toBeVisible()
  // Active employees only: Joko's employment ended.
  const main = page.getByRole('main')
  await expect(main.getByText('Andi Wijaya')).toBeVisible()
  await expect(main.getByText('Siti Rahma')).toBeVisible()
  await expect(main.getByText('Joko Susilo')).toHaveCount(0)

  // The search matches department names too.
  await page.getByRole('searchbox').fill('keuangan')
  await expect(main.getByText('Andi Wijaya')).toBeHidden()
  await main.getByText('Siti Rahma').click()
  if (viewportWidth(page) < 768) {
    await expect(page).toHaveURL(`/df/directory/${employeeIds.siti}`)
    await expect(page.getByRole('heading', { level: 1, name: 'Siti Rahma' })).toBeVisible()
  } else {
    await expect(profileOf(page).getByRole('heading', { name: 'Siti Rahma' })).toBeVisible()
  }
  const profile = profileOf(page)
  await expect(profile.getByRole('link', { name: /Kirim email/ })).toHaveAttribute(
    'href',
    'mailto:siti@example.test',
  )
  // Siti did not show her phone, and Dewi may not see Siti's employment fields.
  await expect(profile.getByRole('link', { name: /Telepon/ })).toHaveCount(0)
  await expect(profile.getByText('Kepegawaian')).toHaveCount(0)
  await expect(profile.getByText('Keuangan', { exact: true }).first()).toBeVisible()
  await expect(profile.getByRole('link', { name: /Andi Wijaya/ })).toBeVisible()
  await expect(profile.getByRole('link', { name: /Dewi Lestari/ })).toBeVisible()
  await expectNoHorizontalOverflow(page)
})

test('a person sees their own employment fields, and the phone they chose to show', async ({
  page,
  api,
}) => {
  signInAs(api, dewiAccount.user.email)
  const dewi = api.accounts[dewiAccount.user.email]
  if (dewi) {
    dewi.user = { ...dewi.user, phone: '+6281234567890', showPhoneInDirectory: true }
  }
  await page.goto(`/df/directory/${employeeIds.dewi}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Dewi Lestari' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Kepegawaian' })).toBeVisible()
  await expect(page.getByText('DF-003')).toBeVisible()
  await expect(page.getByRole('link', { name: /Telepon/ })).toHaveAttribute(
    'href',
    'tel:+6281234567890',
  )
  // Keuangan › Akuntansi: the department with its path.
  await expect(page.getByText('Keuangan › Akuntansi')).toBeVisible()
})

test('an ended employee has no profile for colleagues', async ({ page, api }) => {
  signInAs(api, dewiAccount.user.email)
  await page.goto(`/df/directory/${employeeIds.joko}`)
  await expect(page.getByText('Profil tidak ditemukan').first()).toBeVisible()
})

test('a manager opens "Tim saya" and includes the indirect reports', async ({ page, api }) => {
  signInAs(api, meFixtures.companyAdmin.user.email)
  const df = api.employees.get(ids.df) ?? []
  const dewi = df.find((employee) => employee.id === employeeIds.dewi)
  if (!dewi) throw new Error('Dewi is missing from the fixtures')
  df.push({
    ...dewi,
    id: '01938000-0000-7000-8000-0000000040e2',
    employeeNo: 'DF-010',
    person: {
      ...dewi.person,
      id: '01938000-0000-7000-8000-0000000000e2',
      fullName: 'Eko Prasetyo',
      email: 'eko@example.test',
    },
    managerEmployeeId: dewi.id,
  })

  await page.goto('/df')
  if (viewportWidth(page) < 768) {
    await page
      .getByRole('navigation', { name: 'Navigasi utama' })
      .getByRole('link', { name: 'Lainnya' })
      .click()
    await page.getByRole('link', { name: /^Tim saya/ }).click()
  } else {
    if (viewportWidth(page) < 1024) await page.getByRole('button', { name: 'Perluas menu' }).click()
    await page
      .getByRole('navigation', { name: 'Navigasi utama' })
      .getByRole('link', { name: 'Tim saya' })
      .click()
  }
  await expect(page).toHaveURL('/df/team')
  await expect(page.getByRole('heading', { level: 1, name: 'Tim saya' })).toBeVisible()
  const main = page.getByRole('main')
  await expect(main.getByText('Dewi Lestari')).toBeVisible()
  await expect(main.getByText('Eko Prasetyo')).toHaveCount(0)

  await page.getByRole('switch', { name: 'Termasuk tidak langsung' }).click()
  await expect(page).toHaveURL('/df/team?all=true')
  await expect(main.getByText('Eko Prasetyo')).toBeVisible()
  await expect(main.getByText('Tidak langsung', { exact: true }).first()).toBeVisible()
  expect(api.requestsTo('GET', '/api/v1/me/team').at(-1)?.search).toBe('?include=all')
  await expectNoHorizontalOverflow(page)

  await main.getByText('Eko Prasetyo').click()
  await expect(page).toHaveURL(/\/df\/directory\//)
})

test('a person without reports sees an empty team, and a user without an employment has no "Tim saya"', async ({
  page,
  api,
}) => {
  signInAs(api, dewiAccount.user.email)
  await page.goto('/df/team')
  await expect(page.getByText('Belum ada anggota tim')).toBeVisible()

  // The default persona (a Group Super Admin) has no employment in DF.
  api.me = meFixtures.superAdmin
  await page.goto('/df/more')
  const more = page.getByRole('main')
  await expect(more.getByRole('link', { name: /^Direktori/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /^Tim saya/ })).toHaveCount(0)
})
