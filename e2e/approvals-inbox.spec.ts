import type { Page } from '@playwright/test'
import type { ApprovalDetail } from '../src/api/generated/model'
import { ids, problem } from '../src/test/fixtures'
import {
  approvalIds,
  dewiLeaveApproval,
  jokoCorrectionApproval,
} from '../src/test/fixtures/approvals'
import { dewiAccount } from '../src/test/fixtures/employees'
import type { MockApi } from './support/api'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

// APR-02: the "Persetujuan" inbox, bulk approval, "Pengajuan", the badges and the switcher counts.

function width(page: Page): number {
  return page.viewportSize()?.width ?? 0
}

/** Another of Dewi's requests: a sick day, waiting for Siti. */
function dewiSickDay(): ApprovalDetail {
  const base = dewiLeaveApproval()
  return {
    ...base,
    id: '01938000-0000-7000-8000-00000000a003',
    requestId: '01938000-0000-7000-8000-00000000b003',
    totalSteps: 1,
    submittedAt: new Date(Date.now() - 3600_000).toISOString(),
    stepStartedAt: new Date(Date.now() - 3600_000).toISOString(),
    card: {
      ...base.card,
      title: 'Sakit',
      subtitle: '1 hari kerja',
      period: { from: '2026-12-04', to: '2026-12-04' },
      facts: [],
    },
    steps: [base.steps[0] as ApprovalDetail['steps'][number]],
  }
}

function asSiti(api: MockApi) {
  api.me = api.accounts['siti@example.test'] ?? null
}

test('Siti approves Dewi\'s leave from "Menunggu"', async ({ page, api }) => {
  asSiti(api)
  api.approvals.push({ companyId: ids.df, detail: jokoCorrectionApproval() })
  await page.goto('/df/approvals')
  await expect(page.getByRole('heading', { level: 1, name: 'Persetujuan' })).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Cuti (1)' })).toBeAttached()
  await expectNoHorizontalOverflow(page)

  if (width(page) < 1024) {
    const card = page.getByRole('article').filter({ hasText: 'Dewi Lestari' })
    await expect(card).toContainText('Langkah 1 dari 2')
    await expect(card).toContainText('Menunggu 2 hari')
    await card.getByRole('button', { name: 'Setujui' }).click()
  } else {
    await page.getByRole('button', { name: 'Cuti tahunan' }).click()
    const panel = page.getByRole('complementary', { name: 'Detail pengajuan' })
    await expect(panel.getByText('Diajukan oleh Dewi Lestari')).toBeVisible()
    await panel.getByRole('button', { name: 'Setujui' }).click()
  }
  const sheet = page.getByRole('dialog', { name: 'Setujui pengajuan?' })
  await expect(sheet).toContainText('Cuti tahunan · Dewi Lestari')
  if (width(page) < 768) {
    const box = await sheet.boundingBox()
    expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBeGreaterThanOrEqual(
      (page.viewportSize()?.height ?? 0) - 1,
    )
  }
  await sheet.getByRole('button', { name: 'Setujui' }).click()
  await expect(page.getByText('Pengajuan sudah disetujui.')).toBeVisible()
  expect(api.requestsTo('POST', `/api/v1/approvals/${approvalIds.dewiLeave}/approve`)).toHaveLength(
    1,
  )
})

test('a rejection from the inbox needs a reason, and a decision made first is explained', async ({
  page,
  api,
}) => {
  test.skip(width(page) >= 1024, 'the card buttons are on phones and tablets')
  asSiti(api)
  await page.goto('/df/approvals')
  const card = page.getByRole('article').filter({ hasText: 'Dewi Lestari' })
  await card.getByRole('button', { name: 'Tolak' }).click()
  const sheet = page.getByRole('dialog', { name: 'Tolak pengajuan?' })
  await expect(sheet.getByRole('button', { name: 'Tolak' })).toBeDisabled()
  await sheet.getByLabel(/Alasan penolakan/).fill('Tim sedang penuh minggu itu.')
  api.approvalResponder = () => ({
    status: 409,
    json: {
      ...problem(409, 'APPROVAL_ALREADY_DECIDED'),
      approvalStatus: 'approved',
      decidedBy: { fullName: 'Andi Wijaya' },
      decidedAt: '2026-12-03T02:12:00Z',
    },
  })
  await sheet.getByRole('button', { name: 'Tolak' }).click()
  await expect(sheet.getByRole('alert')).toContainText(
    'Pengajuan ini sudah disetujui oleh Andi Wijaya pada 3 Des 2026',
  )
})

test('an HR Admin approves three requests at once on desktop, and one fails', async ({
  page,
  api,
}) => {
  test.skip(width(page) < 1024, 'bulk approval is on desktop')
  asSiti(api)
  api.approvals.push(
    { companyId: ids.df, detail: jokoCorrectionApproval() },
    { companyId: ids.df, detail: dewiSickDay() },
  )
  api.approvalResponder = (approval) =>
    approval.detail.id === approvalIds.jokoCorrection
      ? {
          status: 409,
          json: {
            ...problem(409, 'CORRECTION_CONFLICT', 'Absensi hari ini sudah berubah.'),
          },
        }
      : undefined
  await page.goto('/df/approvals')
  await page.getByRole('checkbox', { name: 'Pilih semua yang tampil' }).check()
  await expect(page.getByText('3 dipilih')).toBeVisible()
  await page.getByRole('button', { name: 'Setujui (3)' }).click()
  const dialog = page.getByRole('dialog', { name: 'Setujui 3 pengajuan?' })
  await dialog.getByLabel(/Catatan/).fill('Disetujui massal.')
  await dialog.getByRole('button', { name: 'Setujui semua' }).click()
  const results = page.getByRole('dialog', { name: 'Hasil persetujuan' })
  await expect(results.getByRole('status')).toHaveText('2 disetujui, 1 gagal')
  await expect(results).toContainText('Joko Susilo · Koreksi absensi')
  await expect(results).toContainText('Absensi hari ini sudah berubah.')
  const body = api.requestsTo('POST', '/api/v1/approvals/bulk-approve')[0]?.body as {
    items: unknown[]
    note: string
  }
  expect(body.items).toHaveLength(3)
  expect(body.note).toBe('Disetujui massal.')
})

test('Dewi follows her requests in "Pengajuan" and withdraws one', async ({ page, api }) => {
  api.me = api.accounts[dewiAccount.user.email] ?? null
  api.approvals.push({ companyId: ids.df, detail: dewiSickDay() })
  await page.goto('/df/requests')
  await expect(page.getByRole('heading', { level: 1, name: 'Pengajuan' })).toBeVisible()
  await expect(page.getByText('Menunggu persetujuan Siti Rahma (langkah 1 dari 2)')).toBeVisible()
  await expectNoHorizontalOverflow(page)

  const sick =
    width(page) < 1024
      ? page.getByRole('article').filter({ hasText: 'Sakit' })
      : page.getByRole('row').filter({ hasText: 'Sakit' })
  await sick.getByRole('button', { name: 'Batalkan pengajuan' }).click()
  await page
    .getByRole('alertdialog', { name: 'Batalkan pengajuan ini?' })
    .getByRole('button', { name: 'Batalkan pengajuan' })
    .click()
  await expect(page.getByText('Pengajuan sudah dibatalkan.')).toBeVisible()
  await expect(sick.getByText('Dibatalkan')).toBeVisible()

  await page.getByRole('button', { name: 'Ajukan' }).click()
  const sheet = page.getByRole('dialog', { name: 'Ajukan' })
  await expect(sheet.getByText('Koreksi absensi')).toBeVisible()
})

test('the tab shows the waiting count, and the switcher counts the other company', async ({
  page,
  api,
}) => {
  asSiti(api)
  const df18 = jokoCorrectionApproval()
  api.approvals.push({
    companyId: ids.df18,
    detail: { ...df18, id: '01938000-0000-7000-8000-00000000a009' },
  })
  await page.goto('/df')
  await expect(page.getByRole('heading', { level: 1, name: 'Beranda' })).toBeVisible()
  if (width(page) < 768) {
    await expect(page.getByRole('link', { name: /^Persetujuan ?, 1 menunggu$/ })).toBeVisible()
  } else {
    await expect(
      page.getByRole('navigation', { name: 'Navigasi utama' }).getByRole('link', {
        name: /^Persetujuan ?, 1 menunggu$/,
      }),
    ).toBeAttached()
  }
  await page
    .getByRole('button', { name: /Ganti perusahaan/ })
    .first()
    .click()
  await expect(page.getByRole('button', { name: /1 menunggu persetujuan/ })).toContainText(
    'Duta Firza 18',
  )
})

test('"Semua" lists every request for HR, with filters', async ({ page, api }) => {
  asSiti(api)
  api.approvals.push({ companyId: ids.df, detail: jokoCorrectionApproval() })
  await page.goto('/df/approvals/all')
  await expect(page.getByText('Joko Susilo').first()).toBeVisible()
  await expect(page.getByText('Dewi Lestari').first()).toBeVisible()
  await page.getByRole('radio', { name: 'Koreksi absensi' }).check({ force: true })
  await expect(page.getByText('Dewi Lestari')).toHaveCount(0)
  await expectNoHorizontalOverflow(page)
})
