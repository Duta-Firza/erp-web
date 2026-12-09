import type { Page } from '@playwright/test'
import { ids } from '../src/test/fixtures'
import { personIds } from '../src/test/fixtures/employees'
import { MOCK_PASSWORD } from './support/api'
import { LOGO_PNG, STORAGE_ORIGIN } from './support/mock-files'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

// PPL-05: "Akun saya" — photo, name, phone, language and the directory setting.

function viewportWidth(page: Page): number {
  return page.viewportSize()?.width ?? 0
}

/** The user menu: at the end of the top app bar on phones and of the content header from 768 px. */
function userMenuButton(page: Page) {
  return page.getByRole('banner').getByRole('button', { name: 'Menu akun' })
}

const png = { name: 'saya.png', mimeType: 'image/png', buffer: LOGO_PNG }

test('a user changes their photo, name and language and sees them in the shell', async ({
  page,
  api,
}) => {
  await page.goto('/df/more')
  if (viewportWidth(page) < 768) {
    await page.getByRole('link', { name: /^Akun saya/ }).click()
  } else {
    await userMenuButton(page).click()
    await page.getByRole('menuitem', { name: 'Akun saya' }).click()
  }
  await expect(page).toHaveURL('/account')
  await expect(page.getByRole('heading', { level: 1, name: 'Akun saya' })).toBeVisible()
  if (viewportWidth(page) >= 1024) {
    // Desktop: the account pages share a section menu.
    const sections = page.getByRole('navigation', { name: 'Bagian akun' })
    await expect(sections.getByRole('link', { name: 'Profil' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    await expect(sections.getByRole('link', { name: 'Kata sandi' })).toBeVisible()
  }

  // The photo goes straight to storage and is saved at once.
  api.storageDelayMs = 500
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Tambah foto' }).click()
  await (await chooser).setFiles(png)
  await expect(page.getByRole('progressbar', { name: 'Mengunggah foto' })).toBeVisible()
  await expect(page.getByText('Sip, foto profilmu sudah diperbarui.')).toBeVisible()
  const intent = api.requestsTo('POST', '/api/v1/files/uploads')[0]?.body
  expect(intent).toMatchObject({ purpose: 'avatar', fileName: 'saya.png', mimeType: 'image/png' })
  const fileId = [...api.files.keys()][0]
  expect(api.requestsTo('PATCH', '/api/v1/me')[0]?.body).toEqual({ avatarFileId: fileId })
  await expect(page.getByRole('img', { name: 'Admin Grup' }).locator('img')).toHaveAttribute(
    'src',
    new RegExp(`^${STORAGE_ORIGIN}/erp/shared/avatar/`),
  )
  // The shell's avatar shows the photo too.
  await expect(userMenuButton(page).locator('img')).toHaveAttribute(
    'src',
    new RegExp(`^${STORAGE_ORIGIN}/`),
  )
  await expect(page.getByRole('button', { name: 'Ganti foto' })).toBeVisible()

  // The name is saved with Save, which is sticky above the tab bar on phones.
  const save = page.getByRole('button', { name: 'Simpan' })
  await expect(save).toBeDisabled()
  await page.getByLabel(/^Nama lengkap/).fill('Admin Grup Utama')
  if (viewportWidth(page) < 768) await expect(save).toBeInViewport()
  await save.click()
  await expect(page.getByText('Berhasil! Profilmu sudah tersimpan.')).toBeVisible()
  expect(api.requestsTo('PATCH', '/api/v1/me').at(-1)?.body).toEqual({
    fullName: 'Admin Grup Utama',
  })
  await userMenuButton(page).click()
  await expect(page.getByRole('menu').getByText('Admin Grup Utama')).toBeVisible()
  await page.keyboard.press('Escape')
  // On phones the menu also holds a "Bahasa" choice: wait until it is gone.
  await expect(page.getByRole('menu')).toBeHidden()

  // The language applies right away.
  await page.getByLabel('Bahasa').selectOption('en')
  await page.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'My account' })).toBeVisible()
  await expect(page.getByText('Your profile has been saved.')).toBeVisible()
  expect(api.requestsTo('PATCH', '/api/v1/me').at(-1)?.body).toEqual({ locale: 'en' })
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expectNoHorizontalOverflow(page)
})

test('the email is read-only and the phone is checked', async ({ page, api }) => {
  await page.goto('/account')
  const email = page.getByLabel('Email')
  await expect(email).toHaveValue('admin@example.test')
  await expect(email).not.toBeEditable()
  await expect(page.getByText('Hubungi admin untuk mengubah email.')).toBeVisible()

  await page.getByRole('textbox', { name: 'Nomor telepon' }).fill('telepon saya')
  await page.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByText('Masukkan nomor telepon yang valid.')).toBeVisible()
  expect(api.requestsTo('PATCH', '/api/v1/me')).toHaveLength(0)

  // The API stores the phone as E.164; the directory setting is saved with it.
  await page.getByRole('textbox', { name: 'Nomor telepon' }).fill('0812 3456 7890')
  await page.getByRole('switch', { name: 'Tampilkan nomor telepon di direktori' }).click()
  await page.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByText('Berhasil! Profilmu sudah tersimpan.')).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Nomor telepon' })).toHaveValue('+6281234567890')
  expect(api.requestsTo('PATCH', '/api/v1/me').at(-1)?.body).toEqual({
    phone: '0812 3456 7890',
    showPhoneInDirectory: true,
  })
  await expect(
    page.getByRole('switch', { name: 'Tampilkan nomor telepon di direktori' }),
  ).toBeChecked()
})

test('a photo that is not an image is refused before uploading', async ({ page, api }) => {
  await page.goto('/account')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Tambah foto' }).click()
  await (await chooser).setFiles({
    name: 'cv.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.7'),
  })
  await expect(page.getByRole('alert')).toContainText('Gunakan gambar PNG, JPEG, atau WebP.')
  expect(api.requestsTo('POST', '/api/v1/files/uploads')).toHaveLength(0)
})

test('removing the photo asks first and returns to the initials', async ({ page, api }) => {
  if (api.me) {
    api.me = {
      ...api.me,
      user: { ...api.me.user, avatarUrl: `${STORAGE_ORIGIN}/erp/shared/avatar/existing` },
    }
  }
  await page.goto('/account')
  await page.getByRole('button', { name: 'Hapus foto' }).click()
  const confirm = page.getByRole('alertdialog', { name: 'Hapus foto profil?' })
  await confirm.getByRole('button', { name: 'Hapus foto' }).click()
  await expect(page.getByText('Foto profilmu sudah dihapus.')).toBeVisible()
  expect(api.requestsTo('PATCH', '/api/v1/me').at(-1)?.body).toEqual({ avatarFileId: null })
  await expect(page.getByRole('img', { name: 'Admin Grup' })).toHaveText('AG')
  await expect(page.getByRole('button', { name: 'Tambah foto' })).toBeVisible()
})

test('photos show on the employee records', async ({ page, api }) => {
  const andi = api.employees.get(ids.df)?.find((employee) => employee.person.id === personIds.andi)
  if (!andi) throw new Error('Andi is missing from the fixtures')
  andi.person = { ...andi.person, avatarUrl: `${STORAGE_ORIGIN}/erp/shared/avatar/andi` }

  await page.goto('/df/people')
  const photo = page.locator(`img[src="${STORAGE_ORIGIN}/erp/shared/avatar/andi"]`)
  await expect(photo).toBeVisible()
  await page.goto(`/df/people/${andi.id}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Andi Wijaya' })).toBeVisible()
  await expect(photo).toBeVisible()
})

test("after signing in, the app follows the user's language", async ({ page, api }) => {
  api.signOut()
  const admin = api.accounts['admin@example.test']
  if (admin) admin.user = { ...admin.user, locale: 'en' }
  await page.goto('/login')
  await expect(page.getByRole('heading', { level: 1, name: 'Masuk' })).toBeVisible()
  await page.getByLabel('Email').fill('admin@example.test')
  await page.getByLabel(/^Kata sandi/).fill(MOCK_PASSWORD)
  await page.getByRole('button', { name: 'Masuk', exact: true }).click()

  await expect(page.getByRole('heading', { level: 1, name: 'Choose a company' })).toBeVisible()
})
