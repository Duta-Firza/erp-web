import type { Page } from '@playwright/test'
import { feedbackIds } from '../src/test/fixtures/feedback'
import { LOGO_PNG } from './support/mock-files'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

// OPS-06: "Kirim masukan", "Masukan saya" and the group feedback inbox.

function form(page: Page) {
  return page.getByRole('dialog', { name: 'Kirim masukan' })
}

async function openFromHelp(page: Page) {
  await page.goto('/help')
  await page.getByRole('button', { name: /^Kirim masukan/ }).click()
  await expect(form(page)).toBeVisible()
}

test('Dewi sends a suggestion with a screenshot, and sees it in Masukan saya', async ({
  page,
  api,
}) => {
  api.me = api.accounts['dewi@example.test'] ?? null
  await openFromHelp(page)
  const dialog = form(page)
  await dialog.locator('label').filter({ hasText: 'Saran' }).click()
  await dialog.getByLabel('Pesan').fill('Bisa tambahkan pengingat sebelum jam masuk, ya?')
  await dialog.getByLabel('Pilih gambar').setInputFiles({
    name: 'layar.png',
    mimeType: 'image/png',
    buffer: LOGO_PNG,
  })
  await expect(dialog.getByText('layar.png')).toBeVisible()
  await dialog.locator('summary').filter({ hasText: 'Info yang ikut terkirim' }).click()
  await expect(dialog.getByText('Halaman: /help')).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await dialog.getByRole('button', { name: 'Kirim' }).click()

  await expect(page.getByText('Terima kasih! Masukanmu sudah terkirim.')).toBeVisible()
  const sent = api.feedbackRequests[0]
  expect(sent).toMatchObject({ category: 'suggestion', context: { route: '/help', online: true } })
  expect(sent?.attachmentFileId).toBeTruthy()

  await page.goto('/help/feedback')
  await expect(page.getByText('Bisa tambahkan pengingat sebelum jam masuk, ya?')).toBeVisible()
  await expect(page.getByText('Tombol Absen Pulang tidak muncul')).toBeVisible()
})

test('the message needs 10 characters, with a counter', async ({ page }) => {
  await openFromHelp(page)
  const dialog = form(page)
  await dialog.getByLabel('Pesan').fill('pendek')
  await expect(dialog.getByText('6/2000')).toBeVisible()
  await dialog.getByRole('button', { name: 'Kirim' }).click()
  await expect(dialog.getByText('Pesan minimal 10 karakter.')).toBeVisible()
})

test('"Laporkan masalah" on an error sends a bug report with the request ID', async ({
  page,
  api,
}) => {
  api.on('GET', '/api/v1/group/system-status', () => ({
    status: 500,
    json: {
      type: '/problems/internal-error',
      title: 'INTERNAL_ERROR',
      status: 500,
      code: 'INTERNAL_ERROR',
      detail: 'INTERNAL_ERROR',
      instance: '/api/v1/group/system-status',
      requestId: '01938000-0000-7000-8000-0000000e5500',
    },
  }))
  await page.goto('/group/system')
  await page.getByRole('button', { name: 'Laporkan masalah' }).click()
  const dialog = form(page)
  await expect(dialog.getByRole('radio', { name: 'Bug' })).toBeChecked()
  await dialog.getByLabel('Pesan').fill('Status sistem tidak bisa dibuka sama sekali.')
  await dialog.getByRole('button', { name: 'Kirim' }).click()
  await expect(page.getByText('Terima kasih! Masukanmu sudah terkirim.')).toBeVisible()
  expect(api.feedbackRequests[0]).toMatchObject({
    category: 'bug',
    context: { route: '/group/system', requestId: '01938000-0000-7000-8000-0000000e5500' },
  })
})

test('too many reports say when to try again', async ({ page, api }) => {
  api.feedbackRateLimited = true
  await openFromHelp(page)
  const dialog = form(page)
  await dialog.getByLabel('Pesan').fill('Satu masukan lagi untuk tim BILO.')
  await dialog.getByRole('button', { name: 'Kirim' }).click()
  await expect(
    dialog.getByText('Kamu sudah mengirim cukup banyak masukan. Coba lagi dalam 20 menit, ya.'),
  ).toBeVisible()
})

test('offline, the form cannot be sent', async ({ page, context }) => {
  await openFromHelp(page)
  await context.setOffline(true)
  const dialog = form(page)
  await expect(
    dialog.getByText('Kamu sedang offline. Kirim masukan saat sudah terhubung, ya.'),
  ).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Kirim' })).toBeDisabled()
  await context.setOffline(false)
})

test('a group admin reads the inbox and marks an item done', async ({ page, api }) => {
  await page.goto('/group/feedback')
  await expect(page.getByRole('heading', { level: 1, name: 'Masukan' })).toBeVisible()
  await expect(page.getByText('Baru 1')).toBeVisible()
  await expect(page.getByText('Ditinjau 1')).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await page.getByRole('link', { name: /Tombol Absen Pulang tidak muncul/ }).click()

  await expect(page.getByRole('heading', { level: 1, name: 'Detail masukan' })).toBeVisible()
  await expect(page.getByText('Saya sudah coba muat ulang.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Balas lewat email' })).toHaveAttribute(
    'href',
    'mailto:dewi@example.test',
  )
  await page
    .getByRole('group', { name: 'Status' })
    .locator('label')
    .filter({ hasText: 'Selesai' })
    .click()
  await page.getByLabel('Catatan internal').fill('Diperbaiki di rilis berikutnya.')
  await page.getByRole('button', { name: 'Simpan' }).filter({ visible: true }).first().click()
  await expect(page.getByText('Berhasil! Masukan sudah tersimpan.')).toBeVisible()
  expect(api.feedback.find((item) => item.id === feedbackIds.dewiBug)).toMatchObject({
    status: 'done',
    adminNote: 'Diperbaiki di rilis berikutnya.',
  })

  await page.goto('/group/feedback')
  await expect(page.getByText('Bisa tambahkan pengingat sebelum jam masuk?')).toBeVisible()
  await expect(page.getByText('Tombol Absen Pulang tidak muncul')).toBeHidden()
})

test('"Apakah ini membantu?" opens the form about the article', async ({ page }) => {
  await page.goto('/help/clock-in-out')
  await page
    .getByRole('region', { name: 'Apakah ini membantu?' })
    .getByRole('button', { name: 'Kirim masukan' })
    .click()
  await expect(form(page).getByLabel('Pesan')).toHaveValue(
    /^Tentang artikel: Absen masuk dan pulang/,
  )
})
