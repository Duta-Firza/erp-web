import type { Page } from '@playwright/test'
import type { MeResponse, SendInvitationsRequest } from '../src/api/generated/model'
import { ids, meFixtures } from '../src/test/fixtures'
import { addInvitees } from './support/mock-invitations'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

// IAM-03: account status, invitations from the list and the detail, and activation.

const BUDI = '01938000-0000-7000-8000-000000004101'
const EKA = '01938000-0000-7000-8000-000000004102'
const FAJAR = '01938000-0000-7000-8000-000000004103'

/** A status badge (not a filter option) with this text. */
function badge(page: Page, text: string | RegExp) {
  return page.locator('[data-status]', { hasText: text }).first()
}

function isDesktop(page: Page): boolean {
  return (page.viewportSize()?.width ?? 0) >= 1024
}

test.beforeEach(({ api }) => {
  addInvitees(api)
})

test('HR invites several employees from the list and reads what happened', async ({
  page,
  api,
}) => {
  await page.goto('/df/people')
  await expect(page.getByRole('heading', { level: 1, name: 'Pegawai' })).toBeVisible()
  await expect(badge(page, 'Belum diundang')).toBeVisible()
  await expect(badge(page, 'Kedaluwarsa')).toBeVisible()

  if (!isDesktop(page)) {
    // Mobile and tablet: selecting is a mode, so the cards stay links otherwise.
    await page.getByRole('button', { name: 'Pilih', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Pilih', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  }
  // People with an active account or a pending link cannot be picked.
  await expect(
    page.getByRole('checkbox', { name: 'Eka Putri tidak dapat diundang' }),
  ).toBeDisabled()
  await expect(
    page.getByRole('checkbox', { name: 'Andi Wijaya tidak dapat diundang' }),
  ).toBeDisabled()
  await page.getByRole('checkbox', { name: 'Pilih Budi Santoso' }).check()
  await page.getByRole('checkbox', { name: 'Pilih Fajar Nugroho' }).check()
  const bar = page.getByRole('region', { name: 'Pilihan' })
  await expect(bar).toContainText('2 dipilih')
  await expect(bar.getByRole('button', { name: 'Undang' })).toBeInViewport()
  await expectNoHorizontalOverflow(page)

  // Meanwhile someone else invited Fajar: the API skips him and says why.
  const fajar = api.employees.get(ids.df)?.find((employee) => employee.id === FAJAR)
  if (fajar) fajar.accountStatus = 'invited'
  await bar.getByRole('button', { name: 'Undang' }).click()

  const result = page.getByRole('dialog', { name: 'Hasil undangan' })
  await expect(result).toContainText('1 undangan aktivasi terkirim.')
  await expect(result).toContainText('Dilewati (1)')
  await expect(result).toContainText('Fajar Nugroho')
  await expect(result).toContainText('Undangan sebelumnya masih berlaku')
  const sent = api.requestsTo('POST', '/api/v1/invitations').at(-1)?.body as SendInvitationsRequest
  expect(sent.userIds.sort()).toEqual(
    ['01938000-0000-7000-8000-000000001101', '01938000-0000-7000-8000-000000001103'].sort(),
  )
  await result.getByRole('button', { name: 'Tutup' }).first().click()

  // The selection is gone and Budi now shows the date his invitation was sent.
  await expect(bar).toHaveCount(0)
  await expect(badge(page, /Undangan terkirim/)).toBeVisible()
  expect(api.outbox.filter((mail) => mail.template === 'invitation_activate')).toHaveLength(1)
})

test('the account status filter narrows the list', async ({ page, api }) => {
  await page.goto('/df/people?account=expired')
  await expect(page.getByText('Fajar Nugroho').first()).toBeVisible()
  await expect(page.getByText('Budi Santoso')).toHaveCount(0)
  expect(
    api
      .requestsTo('GET', '/api/v1/employees')
      .some((entry) => entry.search.includes('accountStatus=expired')),
  ).toBe(true)
  if (!isDesktop(page)) {
    await page.getByRole('button', { name: /Akun: Kedaluwarsa/ }).click()
    await expect(page.getByText('Budi Santoso')).toBeVisible()
  }
})

test('HR resends, cancels and sends an invitation from the employee page', async ({
  page,
  api,
}) => {
  await page.goto(`/df/people/${EKA}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Eka Putri' })).toBeVisible()
  await expect(badge(page, /Undangan terkirim/)).toBeVisible()

  await page.getByRole('button', { name: 'Kirim ulang' }).click()
  await expect(page.getByText('Undangan baru terkirim ke eka@example.test.')).toBeVisible()
  expect(api.outbox.at(-1)?.to).toBe('eka@example.test')

  await page.getByRole('button', { name: 'Batalkan undangan' }).click()
  const confirm = page.getByRole('alertdialog', { name: 'Batalkan undangan?' })
  await expect(confirm).toContainText('eka@example.test')
  await confirm.getByRole('button', { name: 'Batalkan undangan' }).click()
  await expect(page.getByText('Undangan untuk Eka Putri dibatalkan.')).toBeVisible()
  await expect(badge(page, 'Belum diundang')).toBeVisible()

  await page.getByRole('button', { name: 'Kirim undangan' }).click()
  await expect(page.getByText('Undangan terkirim ke eka@example.test.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Kirim ulang' })).toBeVisible()
})

test('an expired invitation is sent again with a new link', async ({ page, api }) => {
  await page.goto(`/df/people/${FAJAR}`)
  await expect(badge(page, 'Kedaluwarsa')).toBeVisible()
  await page.getByRole('button', { name: 'Kirim ulang' }).click()
  await expect(page.getByText('Undangan baru terkirim ke fajar@example.test.')).toBeVisible()
  expect(api.outbox.at(-1)?.link).toMatch(/^\/activate#token=/)
})

test('an invited employee activates the account from the email and lands in the company', async ({
  page,
  api,
}) => {
  // HR invites Budi.
  await page.goto(`/df/people/${BUDI}`)
  await page.getByRole('button', { name: 'Kirim undangan' }).click()
  await expect(page.getByText('Undangan terkirim ke budi@example.test.')).toBeVisible()
  const link = api.outbox.at(-1)?.link ?? ''

  // Budi opens the link in a fresh browser.
  api.signOut()
  await page.context().clearCookies()
  await page.goto(link)
  await expect(page.getByRole('heading', { level: 1, name: 'Aktifkan akun' })).toBeVisible()
  await expect(page).toHaveURL('/activate')
  await expect(page.getByText('Anda diundang ke Duta Firza.', { exact: false })).toBeVisible()
  await expect(page.getByLabel(/^Email/)).toHaveValue('budi@example.test')
  await expect(page.getByLabel(/^Email/)).toHaveAttribute('readonly', '')
  // The token went in the body of the check, never in a URL.
  const check = api.requestsTo('POST', '/api/v1/auth/activation/check').at(-1)
  expect(check?.body).toEqual({ token: link.split('token=')[1] })
  expect(check?.search).toBe('')

  await page.getByLabel(/^Kata sandi baru/).fill('budi@example.test')
  await page.getByLabel(/^Ulangi kata sandi baru/).fill('budi@example.test')
  await page.getByRole('button', { name: 'Aktifkan akun' }).click()
  await expect(page.getByText('Kata sandi tidak boleh sama dengan alamat email.')).toBeVisible()

  await page.getByLabel(/^Kata sandi baru/).fill('budi-rahasia-2026')
  await page.getByLabel(/^Ulangi kata sandi baru/).fill('budi-rahasia-2026')
  await page.getByRole('button', { name: 'Aktifkan akun' }).click()

  await expect(page).toHaveURL('/df')
  await expect(page.getByRole('heading', { level: 1, name: 'Beranda' })).toBeVisible()
  await expect(page.getByText('Akun Anda aktif. Selamat datang di Duta Firza!')).toBeVisible()
  expect(api.me?.user.email).toBe('budi@example.test')

  // The link works once.
  await page.goto(link)
  await expect(page.getByRole('alert')).toContainText('Undangan tidak berlaku')
})

test('an invalid or missing activation link explains what to do', async ({ page, api }) => {
  api.signOut()
  await page.goto('/activate#token=used-token')
  await expect(page.getByRole('alert')).toContainText('Undangan tidak berlaku')
  await expect(page.getByRole('alert')).toContainText('Minta HR di perusahaan Anda')
  await page.getByRole('link', { name: 'Masuk' }).click()
  await expect(page).toHaveURL('/login')

  await page.goto('/activate')
  await expect(page.getByRole('alert')).toContainText('Tautan tidak lengkap')
})

test('without iam.invitation.manage there is nothing to invite with', async ({ page, api }) => {
  const viewer: MeResponse = structuredClone(meFixtures.superAdmin)
  for (const company of viewer.companies) {
    company.permissions = company.permissions.filter(
      (permission) => permission !== 'iam.invitation.manage',
    )
  }
  api.me = viewer
  await page.goto('/df/people')
  await expect(badge(page, 'Belum diundang')).toBeVisible()
  await expect(page.getByRole('checkbox')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Pilih', exact: true })).toHaveCount(0)

  await page.goto(`/df/people/${BUDI}`)
  await expect(page.getByText('Budi Santoso belum diundang.', { exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Kirim undangan' })).toHaveCount(0)
})
