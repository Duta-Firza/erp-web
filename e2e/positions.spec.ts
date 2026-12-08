import type { Page } from '@playwright/test'
import type { MeResponse } from '../src/api/generated/model'
import { ids, meFixtures } from '../src/test/fixtures'
import { positionIds } from '../src/test/fixtures/positions'
import { expect, test } from './support/test'

// ORG-06: positions and job levels.

function isDesktop(page: Page): boolean {
  return (page.viewportSize()?.width ?? 0) >= 1024
}

async function openItem(page: Page, listName: string, name: string) {
  if (isDesktop(page)) {
    await page.getByRole('button', { name: `Ubah ${name}` }).click()
  } else {
    await page
      .getByRole('list', { name: listName })
      .getByRole('button', { name: new RegExp(name) })
      .click()
  }
}

async function chooseView(page: Page, view: 'Jabatan' | 'Level') {
  await page.getByRole('group', { name: 'Tampilan' }).getByText(view, { exact: true }).click()
}

test('an HR admin adds a level and a position, then archives the position', async ({
  page,
  api,
}) => {
  // HR Admins manage positions (spec: hr_admin gets org.position.manage).
  api.me = meFixtures.companyAdmin
  await page.goto('/df/settings/positions')
  await expect(page.getByRole('heading', { level: 1, name: 'Jabatan dan level' })).toBeVisible()

  await chooseView(page, 'Level')
  await expect(page).toHaveURL(/tab=levels/)
  await page.getByRole('button', { name: 'Tambah level' }).click()
  let form = page.getByRole('dialog', { name: 'Tambah level' })
  await form.getByLabel(/^Nama level/).fill('Kepala Bagian')
  await form.getByLabel(/^Peringkat/).fill('100')
  await form.getByRole('button', { name: 'Simpan' }).click()
  await expect(form.getByText('Peringkat harus bilangan bulat 1–99.')).toBeVisible()
  await form.getByLabel(/^Peringkat/).fill('25')
  await form.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByText('Sip, Kepala Bagian sudah ditambahkan.')).toBeVisible()
  // Most senior first: Manajer (30), Kepala Bagian (25), Supervisor (20), Staf (10).
  const names = isDesktop(page)
    ? page.getByRole('row').locator('td:nth-child(2)')
    : page.getByRole('list', { name: 'Daftar level' }).getByRole('button')
  await expect(names.nth(1)).toContainText('Kepala Bagian')

  await chooseView(page, 'Jabatan')
  await page.getByRole('button', { name: 'Tambah jabatan' }).click()
  form = page.getByRole('dialog', { name: 'Tambah jabatan' })
  await form.getByLabel(/^Nama jabatan/).fill('Kepala Gudang')
  await form.getByLabel(/^Kode/).fill('wh-head')
  await form.getByLabel(/^Departemen/).selectOption({ label: '  Produksi (PRD)' })
  await form.getByLabel(/^Level/).selectOption({ label: 'Kepala Bagian (peringkat 25)' })
  await form.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByText('Sip, Kepala Gudang sudah ditambahkan.')).toBeVisible()
  const [created] = api.requestsTo('POST', '/api/v1/positions').map((entry) => entry.body)
  expect(created).toMatchObject({ title: 'Kepala Gudang', code: 'WH-HEAD' })

  await openItem(page, 'Daftar jabatan', 'Kepala Gudang')
  form = page.getByRole('dialog', { name: 'Ubah Kepala Gudang' })
  await form.getByRole('button', { name: 'Arsipkan' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Arsipkan' }).click()
  await expect(page.getByText('Kepala Gudang diarsipkan.')).toBeVisible()
})

test('a position or level held by active employees cannot be archived', async ({ page, api }) => {
  // Siti holds Manajer HR (one more is counted) and Dewi a Staf-level position.
  api.activeEmployeeCounts.set(`${ids.df}:${positionIds.hrManager}`, 1)
  await page.goto('/df/settings/positions')

  await openItem(page, 'Daftar jabatan', 'Manajer HR')
  let form = page.getByRole('dialog', { name: 'Ubah Manajer HR' })
  await form.getByRole('button', { name: 'Arsipkan' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Arsipkan' }).click()
  await expect(form.getByRole('alert')).toHaveText(
    'Jabatan ini masih dipegang 2 pegawai aktif. Akhiri atau ganti jabatan mereka lebih dulu.',
  )
  await form.getByRole('button', { name: 'Batal' }).click()

  await chooseView(page, 'Level')
  await openItem(page, 'Daftar level', 'Staf')
  form = page.getByRole('dialog', { name: 'Ubah Staf' })
  await form.getByRole('button', { name: 'Arsipkan' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Arsipkan' }).click()
  await expect(form.getByRole('alert')).toContainText('1 pegawai aktif')
})

test('a taken code is shown at the code field', async ({ page }) => {
  await page.goto('/df/settings/positions')
  await page.getByRole('button', { name: 'Tambah jabatan' }).click()
  const form = page.getByRole('dialog', { name: 'Tambah jabatan' })
  await form.getByLabel(/^Nama jabatan/).fill('Direktur')
  await form.getByLabel(/^Kode/).fill('DIR')
  await form.getByRole('button', { name: 'Simpan' }).click()
  await expect(
    form.getByText(
      'Kode ini sudah dipakai jabatan lain di perusahaan ini, termasuk yang diarsipkan.',
    ),
  ).toBeVisible()
})

test('searches positions', async ({ page }) => {
  await page.goto('/df/settings/positions')
  await page.getByLabel('Cari jabatan').fill('akun')
  await expect(page).toHaveURL(/q=akun/)
  await expect(page.getByText('Staf Akuntansi').first()).toBeVisible()
  await expect(page.getByText('Manajer HR')).toHaveCount(0)
})

test('read-only and no-access users', async ({ page, api }) => {
  const dfReader = (permissions: MeResponse['companies'][number]['permissions']) => ({
    id: ids.df,
    code: 'DF',
    displayName: 'Duta Firza',
    brandColor: null,
    logoUrl: null,
    status: 'active' as const,
    roles: [],
    permissions,
    canApprove: false,
  })
  const reader: MeResponse = { ...meFixtures.member, companies: [dfReader(['org.position.read'])] }
  api.me = reader
  await page.goto('/df/settings/positions')
  await expect(
    page.getByText('Kamu bisa melihat jabatan dan level, tapi belum bisa mengubahnya.'),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'Tambah jabatan' })).toHaveCount(0)

  api.me = { ...reader, companies: [dfReader([])] }
  await page.goto('/df/settings/positions')
  await expect(page.getByText('Tidak ada akses')).toBeVisible()
})

test('shows the empty states', async ({ page }) => {
  await page.goto('/dft/settings/positions')
  await expect(page.getByText('Belum ada jabatan')).toBeVisible()
  await chooseView(page, 'Level')
  await expect(page.getByText('Belum ada level')).toBeVisible()
})
