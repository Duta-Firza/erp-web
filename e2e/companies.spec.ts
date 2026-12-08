import type { Page } from '@playwright/test'
import { ids } from '../src/test/fixtures'
import { expect, test } from './support/test'

// ORG-02: company management by a Group Super Admin.

function viewportWidth(page: Page): number {
  return page.viewportSize()?.width ?? 0
}

async function openActions(page: Page, action: string) {
  if (viewportWidth(page) < 768) {
    await page.getByRole('button', { name: 'Tindakan lainnya' }).click()
    await page.getByRole('menuitem', { name: action }).click()
  } else {
    await page.getByRole('button', { name: action, exact: true }).click()
  }
}

test('a super admin creates a company and assigns its admin', async ({ page, api }) => {
  await page.goto('/group/companies')
  await page.getByRole('button', { name: 'Tambah perusahaan' }).click()

  const form = page.getByRole('dialog', { name: 'Tambah perusahaan' })
  await expect(form).toBeVisible()
  if (viewportWidth(page) < 768) {
    // A full-screen form on mobile, with Save always in view.
    await page.waitForTimeout(300)
    const box = await form.boundingBox()
    expect(Math.round(box?.height ?? 0)).toBe(page.viewportSize()?.height)
    await expect(form.getByRole('button', { name: 'Simpan' })).toBeInViewport()
  }
  await form.getByLabel(/^Kode/).fill('dsai')
  await form.getByLabel(/^Nama resmi/).fill('PT Duta Sinergi AI')
  await form.getByLabel(/^Nama tampilan/).fill('DSAI')
  await form.getByLabel(/^Perusahaan induk/).selectOption(ids.df)
  await form.getByRole('button', { name: 'Simpan' }).click()

  await expect(page.getByText('Sip, DSAI sudah ditambahkan.')).toBeVisible()
  await expect(page.getByRole('heading', { level: 1, name: 'DSAI' })).toBeVisible()
  const created = api.requestsTo('POST', '/api/v1/group/companies')
  expect(created.map((entry) => entry.body)).toEqual([
    expect.objectContaining({ code: 'DSAI', parentCompanyId: ids.df }),
  ])

  await page.getByRole('tab', { name: 'Admin' }).click()
  await expect(page.getByText('Belum ada Admin Perusahaan')).toBeVisible()
  await page.getByRole('button', { name: 'Tetapkan admin' }).click()
  const search = page.getByRole('dialog', { name: 'Tetapkan Admin Perusahaan' })
  await search.getByLabel('Cari pengguna').fill('siti')
  await search.getByRole('button', { name: /Siti Rahma/ }).click()

  await expect(page.getByText('Siti Rahma sekarang Admin Perusahaan DSAI.')).toBeVisible()
  await expect(
    page.getByRole('tabpanel').getByText('siti@example.test', { exact: false }),
  ).toBeVisible()
})

test('shows the code error from the API next to the code field', async ({ page }) => {
  await page.goto('/group/companies')
  await page.getByRole('button', { name: 'Tambah perusahaan' }).click()
  const form = page.getByRole('dialog', { name: 'Tambah perusahaan' })
  await form.getByLabel(/^Kode/).fill('DF18')
  await form.getByLabel(/^Nama resmi/).fill('PT Lain')
  await form.getByLabel(/^Nama tampilan/).fill('Lain')
  await form.getByRole('button', { name: 'Simpan' }).click()

  await expect(form.getByText('Kode ini sudah dipakai perusahaan lain.')).toBeVisible()
})

test('searches and filters the list', async ({ page }) => {
  await page.goto('/group/companies')
  await page.getByLabel('Cari perusahaan').fill('teknik')
  await expect(page).toHaveURL(/q=teknik/)
  await expect(page.getByText('Duta Firza Teknik', { exact: true })).toBeVisible()
  await expect(page.getByText('Duta Firza 18', { exact: true })).toHaveCount(0)

  await page.getByLabel('Cari perusahaan').fill('')
  if (viewportWidth(page) < 1024) {
    await page.getByRole('button', { name: 'Filter' }).click()
    const sheet = page.getByRole('dialog', { name: 'Filter' })
    await sheet.locator('label').filter({ hasText: 'Diarsipkan' }).click()
    await sheet.getByRole('button', { name: 'Terapkan' }).click()
    await expect(page.getByRole('button', { name: /Status: Diarsipkan/ })).toBeVisible()
  } else {
    await page.getByLabel('Status').selectOption('archived')
  }
  await expect(page).toHaveURL(/status=archived/)
  await expect(page.getByText('Hmm, belum ketemu perusahaan yang cocok.')).toBeVisible()
})

test('archives a company after confirming its code, then unarchives it', async ({ page, api }) => {
  await page.goto(`/group/companies/${ids.df18}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Duta Firza 18' })).toBeVisible()

  await openActions(page, 'Arsipkan')
  const confirm = page.getByRole('alertdialog', { name: 'Arsipkan Duta Firza 18?' })
  const archive = confirm.getByRole('button', { name: 'Arsipkan' })
  await expect(archive).toBeDisabled()
  await confirm.getByLabel(/Ketik kode perusahaan/).fill('df18')
  await archive.click()

  await expect(page.getByText('Duta Firza 18 diarsipkan.')).toBeVisible()
  await expect(page.getByText(/Perusahaan ini diarsipkan\./)).toBeVisible()
  expect(api.companies.find((company) => company.id === ids.df18)?.status).toBe('archived')

  await openActions(page, 'Aktifkan kembali')
  await page.getByRole('alertdialog').getByRole('button', { name: 'Aktifkan kembali' }).click()
  await expect(page.getByText('Duta Firza 18 aktif kembali.')).toBeVisible()
})

test('edits a company profile', async ({ page, api }) => {
  await page.goto(`/group/companies/${ids.df18}`)
  await openActions(page, 'Ubah')
  const form = page.getByRole('dialog', { name: 'Ubah Duta Firza 18' })
  await form.getByLabel(/^Zona waktu/).selectOption('Asia/Jayapura')
  await form.getByRole('button', { name: 'Simpan' }).click()

  await expect(page.getByText('Perubahan sudah disimpan.')).toBeVisible()
  await expect(page.getByRole('tabpanel').getByText('WIT (Asia/Jayapura)')).toBeVisible()
  expect(
    api.requestsTo('PATCH', `/api/v1/group/companies/${ids.df18}`).map((entry) => entry.body),
  ).toEqual([{ defaultTimezone: 'Asia/Jayapura' }])
})
