import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import { problemResponse } from './support/api'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

// PPL-04: bulk employee import. The sample file is erp-api's test fixture
// (test/fixtures/employee-import/contoh-impor.csv), plus one row with a bad email.

const SAMPLE = readFileSync(new URL('./fixtures/contoh-impor.csv', import.meta.url), 'utf8')
const BAD_ROW = 'bukan-email,Salah Satu,,DF-0199,Tetap,Kantor,FIN,FIN-STF,,HQ-JKT,2026-12-01,'

function viewportWidth(page: Page): number {
  return page.viewportSize()?.width ?? 0
}

async function pickFile(page: Page, file: { name: string; mimeType: string; buffer: Buffer }) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Pilih berkas' }).click()
  await (await chooser).setFiles(file)
}

const csv = (text: string, name = 'pegawai.csv') => ({
  name,
  // Windows browsers often report a .csv as Excel: the extension decides.
  mimeType: 'application/vnd.ms-excel',
  buffer: Buffer.from(text, 'utf8'),
})

test('HR imports a file with one bad row, sees the error, imports the rest', async ({
  page,
  api,
}) => {
  await page.goto('/df/people')
  await page.getByRole('button', { name: 'Tindakan lainnya' }).click()
  await page.getByRole('menuitem', { name: 'Impor pegawai' }).click()
  await expect(page).toHaveURL('/df/people/import')
  await expect(page.getByRole('heading', { level: 1, name: 'Impor pegawai' })).toBeVisible()

  // Step 1: the template, then the upload.
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Unduh templat CSV' }).click()
  expect((await download).suggestedFilename()).toBe('templat-impor-pegawai.csv')
  expect(api.requestsTo('GET', '/api/v1/employee-imports/template').at(-1)?.search).toBe(
    '?format=csv',
  )

  await pickFile(page, csv(`${SAMPLE.trimEnd()}\n${BAD_ROW}\n`))
  expect(api.requestsTo('POST', '/api/v1/files/uploads')[0]?.body).toMatchObject({
    purpose: 'import',
    mimeType: 'text/csv',
  })

  // Step 2: the API checks the file in the background; the page polls.
  await expect(page.getByText(/Memeriksa baris \d+ dari 6/)).toBeVisible()
  await expect(page.getByText('5 siap diimpor')).toBeVisible()
  await expect(page.getByText('1 bermasalah')).toBeVisible()
  await expect(page.getByRole('switch', { name: 'Hanya yang bermasalah' })).toBeChecked()
  await expect(page.getByText('Email: alamat email tidak valid.')).toBeVisible()
  await expect(page.getByText('Rudi Hartono')).toHaveCount(0)
  await expectNoHorizontalOverflow(page)
  await page.getByRole('switch', { name: 'Hanya yang bermasalah' }).click()
  await expect(page.getByText('Rudi Hartono')).toBeVisible()

  // Step 3: confirm, with invitations for the new accounts.
  const importButton = page.getByRole('button', { name: 'Impor 5 pegawai' })
  if (viewportWidth(page) < 768) await expect(importButton).toBeInViewport()
  await importButton.click()
  const sheet = page.getByRole('dialog', { name: 'Impor 5 pegawai?' })
  await expect(sheet.getByRole('checkbox', { name: /Kirim undangan ke akun baru/ })).toBeChecked()
  await sheet.getByRole('button', { name: 'Impor 5 pegawai' }).click()

  // Step 4: the result and the error report.
  await expect(page.getByRole('heading', { name: 'Impor selesai!' })).toBeVisible()
  await expect(page.getByText('5 pegawai berhasil ditambahkan.')).toBeVisible()
  await expect(page.getByText('1 baris dilewati.')).toBeVisible()
  const imported = [...api.imports.values()][0]
  expect(
    api.requestsTo('POST', `/api/v1/employee-imports/${imported?.record.id}/confirm`)[0]?.body,
  ).toEqual({
    sendInvitations: true,
  })
  const report = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Unduh laporan kesalahan' }).click()
  expect((await report).suggestedFilename()).toBe('laporan-kesalahan-impor.csv')

  await page.getByRole('link', { name: 'Lihat pegawai' }).click()
  await expect(page).toHaveURL('/df/people')
  await expect(page.getByText('Rudi Hartono').first()).toBeVisible()
})

test('a file without the required columns is refused with the missing ones', async ({ page }) => {
  await page.goto('/df/people/import')
  await pickFile(page, csv('email,nama_lengkap\nrudi@example.test,Rudi\n'))
  await expect(page.getByRole('heading', { name: 'Impor gagal' })).toBeVisible()
  await expect(page.getByRole('alert')).toContainText(
    'Kolom wajib tidak ditemukan: nomor_pegawai, jenis_kepegawaian, pengaturan_kerja, tanggal_bergabung.',
  )
  await page.getByRole('button', { name: 'Impor berkas lain' }).click()
  await expect(page.getByRole('button', { name: 'Pilih berkas' })).toBeVisible()
})

test('a file with errors only cannot be confirmed, and the import can be cancelled', async ({
  page,
  api,
}) => {
  api.importPolls = 0
  await page.goto('/df/people/import')
  await pickFile(page, csv(`${SAMPLE.split('\n')[0]}\n${BAD_ROW}\n`))
  await expect(page.getByText('0 siap diimpor')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Impor 0 pegawai' })).toBeDisabled()
  await expect(page.getByText(/Belum ada baris yang siap diimpor/)).toBeVisible()

  await page.getByRole('button', { name: 'Batalkan impor' }).click()
  await page
    .getByRole('alertdialog', { name: 'Batalkan impor ini?' })
    .getByRole('button', { name: 'Batalkan impor' })
    .click()
  await expect(page.getByText('Impor dibatalkan.')).toBeVisible()
  await expect(page).toHaveURL('/df/people/import')
  await expect(page.getByRole('button', { name: 'Pilih berkas' })).toBeVisible()
})

test('another running import and a wrong file type are explained', async ({ page, api }) => {
  await page.goto('/df/people/import')
  await pickFile(page, { name: 'cv.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') })
  await expect(page.getByRole('alert')).toContainText('Gunakan berkas XLSX atau CSV.')
  expect(api.requestsTo('POST', '/api/v1/files/uploads')).toHaveLength(0)

  api.on('POST', '/api/v1/employee-imports', () => problemResponse(409, 'IMPORT_IN_PROGRESS'))
  await pickFile(page, csv(SAMPLE))
  await expect(page.getByRole('alert')).toContainText('Masih ada impor yang berjalan')
})

test('only HR can import', async ({ page, api }) => {
  api.me = api.accounts['dewi@example.test'] ?? null
  await page.goto('/df/people/import')
  await expect(page.getByText('Tidak ada akses')).toBeVisible()
})
