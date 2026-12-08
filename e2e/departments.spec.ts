import type { Page } from '@playwright/test'
import type { MeResponse } from '../src/api/generated/model'
import { ids, meFixtures } from '../src/test/fixtures'
import { departmentIds } from '../src/test/fixtures/departments'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

// ORG-05: the department tree.

function isMobile(page: Page): boolean {
  return (page.viewportSize()?.width ?? 0) < 768
}

function tree(page: Page) {
  return page.getByRole('list', { name: 'Struktur departemen' })
}

/** The open department: the detail panel (tablet, desktop) or the sheet (mobile). */
function detail(page: Page, name: string) {
  return isMobile(page)
    ? page.getByRole('dialog', { name })
    : page.getByRole('complementary', { name: 'Detail departemen' })
}

async function openDepartment(page: Page, name: string) {
  await tree(page)
    .getByRole('button', { name: new RegExp(`^${name}`) })
    .click()
  await expect(detail(page, name).getByRole('heading', { name })).toBeVisible()
}

test('builds a three-level branch and moves it', async ({ page, api }) => {
  await page.goto('/df/settings/departments')
  await expect(page.getByRole('heading', { level: 1, name: 'Departemen' })).toBeVisible()

  // A new top-level department, then a child and a grandchild from the detail actions.
  await page.getByRole('button', { name: 'Tambah departemen' }).click()
  let form = page.getByRole('dialog', { name: 'Tambah departemen' })
  await form.getByLabel(/^Nama departemen/).fill('Teknologi Informasi')
  await form.getByLabel(/^Kode/).fill('it')
  await form.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByText('Sip, Teknologi Informasi sudah ditambahkan.')).toBeVisible()

  await openDepartment(page, 'Teknologi Informasi')
  await detail(page, 'Teknologi Informasi')
    .getByRole('button', { name: 'Tambah subdepartemen' })
    .click()
  form = page.getByRole('dialog', { name: 'Tambah departemen' })
  await expect(form.getByLabel(/^Induk departemen/)).toHaveValue(/.+/)
  await form.getByLabel(/^Nama departemen/).fill('Infrastruktur')
  await form.getByLabel(/^Kode/).fill('IT-INF')
  await form.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByText('Sip, Infrastruktur sudah ditambahkan.')).toBeVisible()

  await openDepartment(page, 'Infrastruktur')
  await detail(page, 'Infrastruktur').getByRole('button', { name: 'Tambah subdepartemen' }).click()
  form = page.getByRole('dialog', { name: 'Tambah departemen' })
  await form.getByLabel(/^Nama departemen/).fill('Jaringan')
  await form.getByLabel(/^Kode/).fill('IT-NET')
  await form.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByText('Sip, Jaringan sudah ditambahkan.')).toBeVisible()

  const network = api.departments.get(ids.df)?.find((department) => department.code === 'IT-NET')
  const infra = api.departments.get(ids.df)?.find((department) => department.code === 'IT-INF')
  expect(network?.parentId).toBe(infra?.id)

  // Move the Infrastruktur branch under Keuangan.
  await openDepartment(page, 'Infrastruktur')
  await detail(page, 'Infrastruktur').getByRole('button', { name: 'Ubah atau pindahkan' }).click()
  form = page.getByRole('dialog', { name: 'Ubah Infrastruktur' })
  // The department itself and its sub-departments are not offered as a parent.
  await expect(form.getByRole('option', { name: /Jaringan/ })).toHaveCount(0)
  await form.getByLabel(/^Induk departemen/).selectOption({ label: 'Keuangan (FIN)' })
  await form.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByText('Perubahan Infrastruktur sudah disimpan.')).toBeVisible()
  expect(
    api.requestsTo('PATCH', `/api/v1/departments/${infra?.id}`).map((entry) => entry.body),
  ).toEqual([{ parentId: departmentIds.finance }])
  await expectNoHorizontalOverflow(page)
})

test('deep branches stop indenting and show their path, without horizontal scroll', async ({
  page,
}) => {
  await page.goto('/df/settings/departments')
  const deepest = tree(page).locator('li[data-depth="6"]')
  await expect(deepest).toContainText('Regu Kendali Mutu Satu')
  await expect(deepest).toContainText('Direksi › Operasional › Produksi')
  const indentOf = (depth: number) =>
    tree(page)
      .locator(`li[data-depth="${depth}"]`)
      .evaluate((element) => getComputedStyle(element).paddingLeft)
  expect(await indentOf(6)).toBe(await indentOf(4))
  expect(await indentOf(4)).not.toBe(await indentOf(3))
  await expectNoHorizontalOverflow(page)

  // Collapsing a branch hides its descendants.
  await tree(page).getByRole('button', { name: 'Tutup Operasional' }).click()
  await expect(tree(page).getByText('Produksi', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Buka semua' }).click()
  await expect(tree(page).getByText('Produksi', { exact: true })).toBeVisible()
})

test('a move under its own sub-department is explained', async ({ page, api }) => {
  // Simulate a stale page: the API refuses the move with DEPARTMENT_PARENT_CYCLE.
  api.on('PATCH', '/api/v1/departments/:id', () => ({
    status: 422,
    json: {
      type: '/problems/department-parent-cycle',
      title: 'DEPARTMENT_PARENT_CYCLE',
      status: 422,
      code: 'DEPARTMENT_PARENT_CYCLE',
      detail: 'cycle',
      instance: '/api',
      requestId: 'e2e',
      errors: [{ path: 'parentId', code: 'DEPARTMENT_PARENT_CYCLE', message: 'cycle' }],
    },
  }))
  await page.goto('/df/settings/departments')
  await openDepartment(page, 'Akuntansi')
  await detail(page, 'Akuntansi').getByRole('button', { name: 'Ubah atau pindahkan' }).click()
  const form = page.getByRole('dialog', { name: 'Ubah Akuntansi' })
  await form.getByLabel(/^Induk departemen/).selectOption({ label: 'Direksi (DIR)' })
  await form.getByRole('button', { name: 'Simpan' }).click()

  await expect(
    form.getByText(
      'Departemen tidak bisa dipindahkan ke bawah dirinya sendiri atau ke bawah subdepartemennya.',
    ),
  ).toBeVisible()
})

test('archiving a department in use explains what to move first', async ({ page, api }) => {
  // Siti works in Keuangan; two more active employees are counted on top of her.
  api.activeEmployeeCounts.set(`${ids.df}:${departmentIds.finance}`, 2)
  await page.goto('/df/settings/departments')
  await openDepartment(page, 'Keuangan')
  await detail(page, 'Keuangan').getByRole('button', { name: 'Arsipkan' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Arsipkan' }).click()

  await expect(detail(page, 'Keuangan').getByRole('alert')).toHaveText(
    'Departemen ini belum bisa diarsipkan karena masih punya 1 subdepartemen aktif dan 3 pegawai aktif. Pindahkan mereka ke departemen lain lebih dulu.',
  )
})

test('archives a leaf department and restores it', async ({ page, api }) => {
  // Nobody works in Akuntansi in this test.
  api.employees.set(ids.df, [])
  await page.goto('/df/settings/departments')
  await openDepartment(page, 'Akuntansi')
  await detail(page, 'Akuntansi').getByRole('button', { name: 'Arsipkan' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Arsipkan' }).click()
  await expect(page.getByText('Akuntansi diarsipkan.')).toBeVisible()
  await expect(detail(page, 'Akuntansi').getByText('Diarsipkan')).toBeVisible()

  await detail(page, 'Akuntansi').getByRole('button', { name: 'Pulihkan' }).click()
  await expect(page.getByText('Akuntansi dipulihkan.')).toBeVisible()
})

test('HR admins read the tree; others see no access', async ({ page, api }) => {
  api.me = meFixtures.companyAdmin
  await page.goto('/df/settings/departments')
  await expect(
    page.getByText('Kamu bisa melihat struktur departemen, tapi belum bisa mengubahnya.'),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'Tambah departemen' })).toHaveCount(0)
  await openDepartment(page, 'Keuangan')
  await expect(detail(page, 'Keuangan').getByRole('button', { name: 'Arsipkan' })).toHaveCount(0)

  const member: MeResponse = {
    ...meFixtures.member,
    companies: meFixtures.member.companies.map((company) => ({ ...company, permissions: [] })),
  }
  api.me = member
  await page.goto('/df18/settings/departments')
  await expect(page.getByText('Tidak ada akses')).toBeVisible()
})

test('shows the empty state', async ({ page, api }) => {
  api.departments.set(ids.dft, [])
  await page.goto('/dft/settings/departments')
  await expect(page.getByText('Belum ada departemen')).toBeVisible()
})
