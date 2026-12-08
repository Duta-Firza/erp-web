import type { Page } from '@playwright/test'
import { approvalIds } from '../src/test/fixtures/approvals'
import { andiAccount, dewiAccount } from '../src/test/fixtures/employees'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

// APR-01: approval flows, "Coba alur", and the decisions, withdrawal and reassignment on the
// approval detail.

function isPhone(page: Page): boolean {
  return (page.viewportSize()?.width ?? 0) < 768
}

test('an HR Admin sets DF leave to "Atasan langsung → HR Admin" and tries it', async ({
  page,
  api,
}) => {
  api.me = api.accounts['siti@example.test'] ?? null
  await page.goto('/df/settings/approvals')
  await expect(page.getByRole('heading', { level: 1, name: 'Alur persetujuan' })).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await page
    .getByRole('main')
    .getByRole('link', { name: /^Cuti( |$)/ })
    .click()

  await expect(page.getByRole('heading', { level: 1, name: 'Alur Cuti' })).toBeVisible()
  await page.getByRole('button', { name: 'Tambah langkah' }).click()
  const sheet = page.getByRole('dialog', { name: 'Tambah langkah' })
  await sheet.getByText('Peran', { exact: true }).click()
  await expect(sheet.getByLabel('Peran', { exact: true }).last()).toHaveValue('hr_admin')
  await expectNoHorizontalOverflow(page)
  if (isPhone(page)) {
    // A bottom sheet on phones: anchored to the bottom of the screen.
    const box = await sheet.boundingBox()
    const height = page.viewportSize()?.height ?? 0
    expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBeGreaterThanOrEqual(height - 1)
  }
  await sheet.getByRole('button', { name: 'Terapkan' }).click()
  const steps = page.getByRole('region', { name: 'Langkah persetujuan' })
  await expect(steps.getByText('HR Admin', { exact: true })).toBeVisible()

  // "Coba alur" on Dewi, whose manager is Siti, who is also the HR Admin: step 2 is skipped.
  const preview = page.getByRole('region', { name: 'Coba alur' })
  await preview.getByRole('button', { name: 'Pilih pegawai' }).click()
  const picker = page.getByRole('dialog', { name: 'Pegawai' })
  await picker.getByRole('button', { name: /Dewi Lestari/ }).click()
  await expect(preview.getByText('Langkah 1')).toBeVisible()
  await expect(preview.getByText('Siti Rahma')).toBeVisible()
  await expect(
    preview.getByText('Dilewati: penyetuju sudah menyetujui langkah sebelumnya.'),
  ).toBeVisible()
  await expectNoHorizontalOverflow(page)

  await page.getByRole('button', { name: 'Simpan' }).click()
  await expect(
    page.getByText(
      'Alur persetujuan sudah disimpan. Pengajuan yang sedang berjalan tetap memakai alur lama.',
    ),
  ).toBeVisible()
  expect(api.requestsTo('PUT', '/api/v1/approval-flows/leave_request')).toHaveLength(1)

  await page.goto('/df/settings/approvals')
  await expect(page.getByText('HR Admin').first()).toBeVisible()
})

test('the step sheet offers each resolver and its field', async ({ page }) => {
  await page.goto('/df/settings/approvals/attendance_correction')
  await expect(page.getByRole('heading', { level: 1, name: 'Alur Koreksi absensi' })).toBeVisible()
  await expect(
    page.getByText('Langkah 2 akan dialihkan: belum ada yang memegang peran ini.'),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Ubah langkah 2' }).click()
  const sheet = page.getByRole('dialog', { name: 'Ubah langkah 2' })
  await expect(sheet.getByRole('radio', { name: 'Peran' })).toBeChecked()
  await sheet.getByText('Jabatan', { exact: true }).click()
  await expect(sheet.getByLabel('Jabatan', { exact: true }).last()).toBeVisible()
  await sheet.getByText('Atasan tingkat ke-…').click()
  await expect(sheet.getByLabel('Tingkat atasan')).toHaveValue('2')
  await sheet.getByText('Orang tertentu').click()
  await expect(sheet.getByRole('group', { name: 'Orang' })).toBeVisible()
  await expectNoHorizontalOverflow(page)
})

test("Siti approves Dewi's leave with a note, and step 2 starts", async ({ page, api }) => {
  api.me = api.accounts['siti@example.test'] ?? null
  await page.goto(`/df/approvals/${approvalIds.dewiLeave}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Cuti tahunan' })).toBeVisible()
  await expect(page.getByText('Diajukan oleh Dewi Lestari')).toBeVisible()
  await expectNoHorizontalOverflow(page)

  await page.getByRole('button', { name: 'Setujui' }).click()
  const sheet = page.getByRole('dialog', { name: 'Setujui pengajuan?' })
  await sheet.getByLabel(/Catatan/).fill('Selamat berlibur.')
  await sheet.getByRole('button', { name: 'Setujui' }).click()
  await expect(page.getByText('Pengajuan sudah disetujui.')).toBeVisible()
  const history = page.getByRole('region', { name: 'Riwayat' })
  await expect(history.getByText('Disetujui oleh Siti Rahma (langkah 1)')).toBeVisible()
  await expect(history.getByText('Selamat berlibur.')).toBeVisible()
  // Siti is also the HR Admin of step 2: she may decide again.
  await expect(page.getByRole('button', { name: 'Setujui' })).toBeVisible()
})

test('a rejection needs a reason, and a decision made first by someone else is explained', async ({
  page,
  api,
}) => {
  api.me = api.accounts['siti@example.test'] ?? null
  await page.goto(`/df/approvals/${approvalIds.dewiLeave}`)
  await page.getByRole('button', { name: 'Tolak' }).click()
  const sheet = page.getByRole('dialog', { name: 'Tolak pengajuan?' })
  const reject = sheet.getByRole('button', { name: 'Tolak' })
  await expect(reject).toBeDisabled()
  await sheet.getByLabel(/Alasan penolakan/).fill('Tim')
  await expect(reject).toBeDisabled()
  await sheet.getByLabel(/Alasan penolakan/).fill('Tim sedang penuh minggu itu.')

  // Andi approved it a moment earlier.
  const approval = api.approvals.find((item) => item.detail.id === approvalIds.dewiLeave)
  if (approval) {
    approval.detail.status = 'approved'
    approval.detail.currentStep = null
    approval.detail.decidedAt = '2026-12-03T02:12:00Z'
    approval.detail.history.push({
      id: 'h-andi',
      action: 'approve',
      step: 1,
      actor: { type: 'user', userId: andiAccount.user.id, fullName: 'Andi Wijaya' },
      reason: null,
      reasonCode: null,
      metadata: null,
      actedAt: '2026-12-03T02:12:00Z',
    })
  }
  await reject.click()
  await expect(sheet.getByRole('alert')).toContainText(
    'Pengajuan ini sudah disetujui oleh Andi Wijaya pada 3 Des 2026',
  )
})

test('HR reassigns a waiting step to someone else', async ({ page, api }) => {
  await page.goto(`/df/approvals/${approvalIds.dewiLeave}`)
  await page.getByRole('button', { name: 'Tugaskan ulang' }).click()
  const sheet = page.getByRole('dialog', { name: 'Tugaskan ulang' })
  await expect(sheet).toContainText('Siti Rahma')
  await sheet.getByRole('button', { name: /Pilih orang/ }).click()
  const picker = page.getByRole('dialog', { name: 'Penyetuju baru' })
  await picker.getByRole('checkbox', { name: /Andi Wijaya/ }).check()
  await picker.getByRole('button', { name: 'Pilih', exact: true }).click()
  await sheet.getByLabel(/Alasan/).fill('Siti sedang cuti minggu ini.')
  await sheet.getByRole('button', { name: 'Tugaskan' }).click()
  await expect(page.getByText('Pengajuan sudah ditugaskan ulang.')).toBeVisible()
  await expect(page.getByText('Langkah 1 ditugaskan ulang oleh Admin Grup')).toBeVisible()
  const body = api.requestsTo('POST', `/api/v1/approvals/${approvalIds.dewiLeave}/reassign`)[0]
    ?.body as { userIds: string[] }
  expect(body.userIds).toEqual([andiAccount.user.id])
})

test('Dewi withdraws her waiting request', async ({ page, api }) => {
  api.me = api.accounts[dewiAccount.user.email] ?? null
  await page.goto(`/df/approvals/${approvalIds.dewiLeave}`)
  await expect(page.getByRole('button', { name: 'Setujui' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Batalkan pengajuan' }).click()
  await page
    .getByRole('alertdialog', { name: 'Batalkan pengajuan ini?' })
    .getByRole('button', { name: 'Batalkan pengajuan' })
    .click()
  await expect(page.getByText('Pengajuan sudah dibatalkan.')).toBeVisible()
  await expect(page.getByText('Dibatalkan oleh Dewi Lestari')).toBeVisible()
})
