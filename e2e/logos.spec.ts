import type { Locator, Page } from '@playwright/test'
import { ids } from '../src/test/fixtures'
import { LOGO_PNG, STORAGE_ORIGIN } from './support/mock-files'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

// PLT-02: logo uploads straight to (mocked) storage, and the logo in the app.

function viewportWidth(page: Page): number {
  return page.viewportSize()?.width ?? 0
}

async function openEditForm(page: Page) {
  await page.goto(`/group/companies/${ids.df18}`)
  if (viewportWidth(page) < 768) {
    await page.getByRole('button', { name: 'Tindakan lainnya' }).click()
    await page.getByRole('menuitem', { name: 'Ubah' }).click()
  } else {
    await page.getByRole('button', { name: 'Ubah', exact: true }).click()
  }
  return page.getByRole('dialog', { name: 'Ubah Duta Firza 18' })
}

/** Picks a file through the "Unggah logo"/"Ganti" button, like a user. */
async function pickFile(
  page: Page,
  scope: Locator,
  file: { name: string; mimeType: string; buffer: Buffer },
) {
  const chooser = page.waitForEvent('filechooser')
  await scope.getByRole('button', { name: /^(Unggah logo|Ganti)$/ }).click()
  await (await chooser).setFiles(file)
}

const png = { name: 'logo-df18.png', mimeType: 'image/png', buffer: LOGO_PNG }

test('a super admin uploads a company logo and sees it in the switcher', async ({ page, api }) => {
  const form = await openEditForm(page)
  const logo = form.getByRole('group', { name: 'Logo' })
  // While the file goes to storage, a progress bar shows.
  api.storageDelayMs = 600
  await pickFile(page, logo, png)
  await expect(logo.getByRole('progressbar', { name: 'Mengunggah logo' })).toBeVisible()
  await expect(logo.getByRole('img', { name: 'Duta Firza 18' }).locator('img')).toHaveAttribute(
    'src',
    /^blob:/,
  )
  await expect(
    logo.getByText('Perubahan logo tersimpan setelah kamu menekan Simpan.'),
  ).toBeVisible()
  await expectNoHorizontalOverflow(page)

  // Presign, PUT straight to storage with the signed headers, then complete.
  const intent = api.requestsTo('POST', '/api/v1/files/uploads')[0]?.body
  expect(intent).toEqual({
    purpose: 'company_logo',
    fileName: 'logo-df18.png',
    mimeType: 'image/png',
    sizeBytes: LOGO_PNG.length,
    companyId: ids.df18,
  })
  const put = api.storageRequests.find((entry) => entry.method === 'PUT')
  expect(put?.url).toMatch(new RegExp(`^${STORAGE_ORIGIN}/erp/tmp/`))
  expect(api.requests.some((entry) => entry.path.endsWith('/complete'))).toBe(true)

  await form.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByText('Perubahan sudah disimpan.')).toBeVisible()
  const patch = api.requestsTo('PATCH', `/api/v1/group/companies/${ids.df18}`).at(-1)?.body
  expect(patch).toEqual({ logoFileId: expect.stringMatching(/^01938000-/) })

  // In DF18, the switcher shows the logo (served by storage, not the API).
  await page.goto('/df18')
  await expect(page.getByRole('heading', { level: 1, name: 'Beranda' })).toBeVisible()
  // The top app bar on mobile, the rail or sidebar from 768 px.
  const logos = page.locator(`img[src^="${STORAGE_ORIGIN}/erp/company/company_logo/"]:visible`)
  await expect(logos.first()).toBeVisible()
})

test('the group logo shows on the login page', async ({ page, api }) => {
  await page.goto('/group/settings')
  const logo = page.getByRole('group', { name: 'Logo' })
  await pickFile(page, logo, { ...png, name: 'grup.png' })
  await expect(logo.getByRole('img').locator('img')).toHaveAttribute('src', /^blob:/)
  await page.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByText('Sip, pengaturan grup sudah disimpan.')).toBeVisible()
  expect(api.groupSettings.logoUrl).toMatch(/\/erp\/shared\/group_logo\//)

  api.signOut()
  await page.context().clearCookies()
  await page.goto('/login')
  await expect(page.locator(`img[src^="${STORAGE_ORIGIN}/erp/shared/group_logo/"]`)).toBeVisible()
})

test('files the API would refuse are refused before uploading', async ({ page, api }) => {
  const form = await openEditForm(page)
  const logo = form.getByRole('group', { name: 'Logo' })

  await pickFile(page, logo, { name: 'logo.gif', mimeType: 'image/gif', buffer: LOGO_PNG })
  await expect(logo.getByRole('alert')).toHaveText('Gunakan gambar PNG, JPEG, atau WebP.')

  const big = Buffer.concat([LOGO_PNG, Buffer.alloc(2 * 1024 * 1024)])
  await pickFile(page, logo, { name: 'besar.png', mimeType: 'image/png', buffer: big })
  await expect(logo.getByRole('alert')).toHaveText(
    'Ukuran gambar maksimal 2 MB. Kecilkan gambar, lalu coba lagi.',
  )
  expect(api.requestsTo('POST', '/api/v1/files/uploads')).toHaveLength(0)
})

test('a file whose content is not its type is refused by the API', async ({ page, api }) => {
  const form = await openEditForm(page)
  const logo = form.getByRole('group', { name: 'Logo' })
  const fake = { name: 'palsu.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') }
  await pickFile(page, logo, fake)
  await expect(logo.getByRole('alert')).toContainText('Isi berkas tidak sesuai dengan jenisnya.')
  expect(api.files.size).toBe(0)
  // Nothing to save: the form keeps the old (no) logo.
  await expect(logo.getByRole('button', { name: 'Hapus' })).toHaveCount(0)
})

test('an upload that cannot reach storage says so', async ({ page, api }) => {
  const form = await openEditForm(page)
  const logo = form.getByRole('group', { name: 'Logo' })
  api.storageDown = true
  await pickFile(page, logo, png)
  await expect(logo.getByRole('alert')).toHaveText(
    'Gambar belum bisa diunggah. Periksa koneksi internetmu, lalu coba lagi.',
  )
})

test('a logo can be removed', async ({ page, api }) => {
  const df18 = api.companies.find((company) => company.id === ids.df18)
  api.files.set('01938000-0000-7000-b000-0000000000ff', {
    purpose: 'company_logo',
    mimeType: 'image/png',
    url: `${STORAGE_ORIGIN}/erp/company/company_logo/old?X-Amz-Signature=e2e`,
    body: LOGO_PNG,
  })
  if (df18) {
    df18.logoFileId = '01938000-0000-7000-b000-0000000000ff'
    df18.logoUrl = `${STORAGE_ORIGIN}/erp/company/company_logo/old?X-Amz-Signature=e2e`
  }
  const form = await openEditForm(page)
  const logo = form.getByRole('group', { name: 'Logo' })
  await expect(logo.getByRole('img').locator('img')).toHaveAttribute('src', /\/old\?/)
  await logo.getByRole('button', { name: 'Hapus' }).click()
  await expect(logo.getByRole('img').locator('img')).toHaveCount(0)
  await form.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByText('Perubahan sudah disimpan.')).toBeVisible()
  expect(api.requestsTo('PATCH', `/api/v1/group/companies/${ids.df18}`).at(-1)?.body).toEqual({
    logoFileId: null,
  })
})
