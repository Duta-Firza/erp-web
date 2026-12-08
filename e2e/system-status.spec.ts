import type { Page } from '@playwright/test'
import { allPermissions } from '../src/test/fixtures'
import { systemStatusFixture } from '../src/test/fixtures/system-status'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

// OPS-04: "Status sistem" and the browser's error tracking.

function isDesktop(page: Page): boolean {
  return (page.viewportSize()?.width ?? 0) >= 1024
}

test('a healthy system says so, with every service, queue and job', async ({ page, api }) => {
  await page.goto('/group/system')
  await expect(page.getByRole('heading', { level: 1, name: 'Status sistem' })).toBeVisible()
  await expect(page.getByText('Semua sistem berjalan normal.')).toBeVisible()
  const services = page.getByRole('region', { name: 'Layanan' })
  await expect(services).toContainText('Database')
  await expect(services).toContainText('Email (SMTP)')
  await expect(page.getByRole('region', { name: 'Worker' })).toContainText('Aktif')
  await expect(page.getByRole('region', { name: 'Antrean' })).toContainText('Cuti')
  await expect(page.getByRole('region', { name: 'Tugas terjadwal' })).toContainText('Akrual cuti')
  await expect(page.getByRole('region', { name: 'Tugas terjadwal' })).toContainText(
    'people.employments.close:Asia/Jakarta',
  )
  await expectNoHorizontalOverflow(page)

  const before = api.requestsTo('GET', '/api/v1/group/system-status').length
  await page.getByRole('button', { name: 'Periksa lagi' }).click()
  await expect
    .poll(() => api.requestsTo('GET', '/api/v1/group/system-status').length)
    .toBeGreaterThan(before)
})

test('a degraded system names what is wrong, and a queue shows its last failures', async ({
  page,
  api,
}) => {
  api.systemStatus = systemStatusFixture('degraded')
  await page.goto('/group/system')
  await expect(page.getByText('Ada layanan yang perlu dicek.')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Layanan' })).toContainText('Tidak terhubung')
  await expect(page.getByRole('region', { name: 'Worker' })).toContainText('Terlambat')
  await expect(page.getByRole('region', { name: 'Tugas terjadwal' })).toContainText('Terlambat')

  const queues = page.getByRole('region', { name: 'Antrean' })
  if (isDesktop(page)) await queues.getByRole('button', { name: 'Cuti' }).click()
  else await queues.getByRole('button', { name: /^Cuti/ }).click()
  const sheet = page.getByRole('dialog', { name: 'Kegagalan terakhir: Cuti' })
  await expect(sheet).toContainText('leave.accrual.tick')
  await expect(sheet).toContainText('ECONNREFUSED')
  await expectNoHorizontalOverflow(page)
})

test('a system without its database is down', async ({ page, api }) => {
  api.systemStatus = systemStatusFixture('down')
  await page.goto('/group/system')
  await expect(page.getByText('Sistem sedang bermasalah.')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Worker' })).toContainText('Tidak aktif')
})

test('without the permission, the page shows the no-access state', async ({ page, api }) => {
  if (!api.me) throw new Error('signed out')
  api.me = {
    ...api.me,
    groupPermissions: allPermissions.filter((code) => code !== 'platform.system_status.read'),
  }
  await page.goto('/group/system')
  await expect(page.getByRole('heading', { name: 'Tidak ada akses' })).toBeVisible()
})

test('without a DSN, the app loads no Sentry code', async ({ page, api }) => {
  const scripts: string[] = []
  page.on('request', (request) => {
    if (request.resourceType() === 'script') scripts.push(new URL(request.url()).pathname)
  })
  await page.goto('/df')
  await expect(page.getByRole('heading', { level: 1, name: 'Beranda' })).toBeVisible()
  await expect.poll(() => api.requestsTo('GET', '/api/v1/client-config').length).toBe(1)
  await page.waitForLoadState('networkidle')
  expect(scripts.filter((path) => /sentry/i.test(path))).toEqual([])
})
