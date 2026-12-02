import type { Page } from '@playwright/test'
import type { CreateEmployeeRequest, MeResponse } from '../src/api/generated/model'
import { ids, meFixtures, problem } from '../src/test/fixtures'
import { employeeIds } from '../src/test/fixtures/employees'
import { positionIds } from '../src/test/fixtures/positions'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

// PPL-01: employee records.

function isDesktop(page: Page): boolean {
  return (page.viewportSize()?.width ?? 0) >= 1024
}

async function openEmployee(page: Page, name: string) {
  if (isDesktop(page)) {
    await page.getByRole('link', { name, exact: true }).click()
  } else {
    await page
      .getByRole('list', { name: 'Daftar pegawai' })
      .getByRole('link', { name: new RegExp(name) })
      .click()
  }
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
}

test('HR adds a new employee with a position', async ({ page, api }) => {
  await page.goto('/df/people')
  await expect(page.getByRole('heading', { level: 1, name: 'Pegawai' })).toBeVisible()
  await page.getByRole('link', { name: 'Tambah pegawai' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Tambah pegawai' })).toBeVisible()
  // Below 768 px, Save is sticky above the tab bar.
  if ((page.viewportSize()?.width ?? 0) < 768) {
    await expect(page.getByRole('button', { name: 'Simpan' })).toBeInViewport()
  }

  await page.getByLabel(/^Email/).fill('eko@example.test')
  await page.getByLabel(/^Nama lengkap/).fill('Eko Prasetyo')
  await page.getByLabel(/^Nomor pegawai/).fill('DF-010')
  await page.getByLabel(/^Status kepegawaian/).selectOption('contract')
  await page.getByLabel(/^Tanggal bergabung/).fill('2026-12-01')
  await page.getByLabel(/^Tanggal akhir kontrak/).fill('2026-11-30')
  await page.getByLabel(/^Departemen/).selectOption({ label: 'Keuangan (FIN)' })

  // The manager comes from a search of active employees.
  const manager = page.getByRole('group', { name: 'Atasan langsung' })
  await manager.getByRole('button', { name: 'Pilih pegawai' }).click()
  const picker = page.getByRole('dialog', { name: 'Atasan langsung' })
  await picker.getByLabel('Cari pegawai').fill('siti')
  await picker.getByRole('button', { name: /Siti Rahma/ }).click()
  await expect(manager).toContainText('Siti Rahma')

  await page.getByRole('button', { name: 'Tambah jabatan' }).click()
  await page.getByLabel(/^Jabatan 1/).selectOption({ label: 'Staf Akuntansi (ACC-STF)' })
  await page.getByRole('button', { name: 'Simpan' }).click()
  await expect(
    page.getByText('Tanggal akhir kontrak tidak boleh sebelum tanggal bergabung.'),
  ).toBeVisible()
  await page.getByLabel(/^Tanggal akhir kontrak/).fill('2027-11-30')
  await page.getByRole('button', { name: 'Simpan' }).click()

  await expect(page.getByText('Eko Prasetyo ditambahkan sebagai pegawai.')).toBeVisible()
  await expect(page.getByRole('heading', { level: 1, name: 'Eko Prasetyo' })).toBeVisible()
  const [body] = api
    .requestsTo('POST', '/api/v1/employees')
    .map((entry) => entry.body as CreateEmployeeRequest)
  expect(body).toMatchObject({
    email: 'eko@example.test',
    employmentType: 'contract',
    contractEndDate: '2027-11-30',
    managerEmployeeId: employeeIds.siti,
    positions: [{ positionId: positionIds.accountant, isPrimary: true }],
  })
  await page.getByRole('tab', { name: 'Jabatan' }).click()
  await expect(page.getByText('Staf Akuntansi')).toBeVisible()
  await expectNoHorizontalOverflow(page)
})

test('the email lookup says an account exists before saving, and links it', async ({
  page,
  api,
}) => {
  // Rina already works for DF18; DF adds her too.
  await page.goto('/df/people/new')
  await page.getByLabel(/^Email/).fill('Rina@Example.test')
  await expect(page.getByText('Akun sudah ada: Rina Wulandari')).toBeVisible()
  // The person fields are ignored when linking, so they are locked and show the account's name.
  await expect(page.getByLabel(/^Nama lengkap/)).toBeDisabled()
  await expect(page.getByLabel(/^Nama lengkap/)).toHaveValue('Rina Wulandari')
  await expect(page.getByLabel(/^Nomor telepon/)).toBeDisabled()
  await page.getByLabel(/^Nomor pegawai/).fill('DF-011')
  await page.getByRole('button', { name: 'Simpan' }).click()

  // The notice after saving stays as the fallback.
  await expect(page.getByText(/rina@example\.test sudah memiliki akun/)).toBeVisible()
  await expect(page.getByRole('heading', { level: 1, name: 'Rina Wulandari' })).toBeVisible()
  await expect(page.getByText(/DF18/)).toHaveCount(0)
  const created = api.requestsTo('POST', '/api/v1/employees').at(-1)?.body as CreateEmployeeRequest
  expect(created.fullName).toBe('Rina Wulandari')
  expect(created.phone).toBeNull()
  // Only the email went to the lookup, in the body.
  const lookups = api.requestsTo('POST', '/api/v1/employees/email-lookup')
  expect(lookups.at(-1)?.body).toEqual({ email: 'rina@example.test' })
  expect(lookups.every((entry) => entry.search === '')).toBe(true)
})

test('the email lookup flags an active employee and says nothing for a new email', async ({
  page,
  api,
}) => {
  await page.goto('/df/people/new')
  await page.getByLabel(/^Email/).fill('siti@example.test')
  const email = page.getByLabel(/^Email/)
  await expect(
    page.getByText('Siti Rahma sudah menjadi pegawai aktif di perusahaan ini.'),
  ).toBeVisible()
  await expect(email).toHaveAttribute('aria-invalid', 'true')
  await page.getByLabel(/^Nama lengkap/).fill('Siti Rahma')
  await page.getByLabel(/^Nomor pegawai/).fill('DF-099')
  await page.getByRole('button', { name: 'Simpan' }).click()
  await expect(email).toBeFocused()
  expect(api.requestsTo('POST', '/api/v1/employees')).toHaveLength(0)

  // A new email: no notice, the person fields stay editable. Leaving the field looks it up at once.
  await email.fill('orang.baru@example.test')
  await email.blur()
  await expect
    .poll(() => api.requestsTo('POST', '/api/v1/employees/email-lookup').at(-1)?.body)
    .toEqual({ email: 'orang.baru@example.test' })
  await expect(page.getByText(/sudah menjadi pegawai aktif/)).toHaveCount(0)
  await expect(page.getByText(/Akun sudah ada/)).toHaveCount(0)
  await expect(page.getByLabel(/^Nama lengkap/)).toBeEnabled()
})

test('API errors are shown at their fields', async ({ page, api }) => {
  await page.goto('/df/people/new')
  await page.getByLabel(/^Email/).fill('baru@example.test')
  await page.getByLabel(/^Nama lengkap/).fill('Pegawai Baru')
  await page.getByLabel(/^Nomor pegawai/).fill('DF-001')
  await page.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByText('Nomor pegawai ini sudah dipakai pegawai aktif lain.')).toBeVisible()

  // Saved before the lookup answered: the API's 409 is still explained.
  api.on('POST', '/api/v1/employees/email-lookup', () => ({
    status: 503,
    json: problem(503, 'SERVICE_UNAVAILABLE'),
  }))
  await page.getByLabel(/^Email/).fill('siti@example.test')
  await page.getByLabel(/^Nomor pegawai/).fill('DF-099')
  await page.getByRole('button', { name: 'Simpan' }).click()
  await expect(
    page.getByText('Orang ini sudah memiliki kepegawaian aktif di perusahaan ini.'),
  ).toBeVisible()
})

test('person data is read-only once the account is in use', async ({ page }) => {
  await page.goto(`/df/people/${employeeIds.siti}/edit`)
  await expect(page.getByText(/Data pribadi dikelola oleh pemilik akun/)).toBeVisible()
  await expect(page.getByLabel(/^Nama lengkap/)).toBeDisabled()

  await page.goto(`/df/people/${employeeIds.dewi}/edit`)
  await expect(page.getByLabel(/^Nama lengkap/)).toBeEnabled()
})

test('a manager cycle is refused at the manager field', async ({ page }) => {
  // Andi manages Siti, who manages Dewi: Dewi cannot become Andi's manager.
  await page.goto(`/df/people/${employeeIds.andi}/edit`)
  const manager = page.getByRole('group', { name: 'Atasan langsung' })
  await manager.getByRole('button', { name: 'Pilih pegawai' }).click()
  const picker = page.getByRole('dialog', { name: 'Atasan langsung' })
  await picker.getByRole('button', { name: /Dewi Lestari/ }).click()
  await page.getByRole('button', { name: 'Simpan' }).click()
  await expect(
    page.getByText('Atasan ini akan membuat hubungan atasan yang berputar. Pilih atasan lain.'),
  ).toBeVisible()
})

test('adds and ends a position', async ({ page }) => {
  await page.goto(`/df/people/${employeeIds.dewi}?tab=positions`)
  await page.getByRole('button', { name: 'Tambah jabatan' }).click()
  let sheet = page.getByRole('dialog', { name: 'Tambah jabatan untuk Dewi Lestari' })
  // She already has a primary position: adding another primary is refused.
  await sheet.getByLabel(/^Jabatan/).selectOption({ label: 'Manajer HR (HR-MGR)' })
  await sheet.getByLabel(/Jadikan jabatan utama/).check()
  await sheet.getByRole('button', { name: 'Simpan' }).click()
  await expect(sheet.getByText(/sudah memiliki jabatan utama yang aktif/)).toBeVisible()
  await sheet.getByLabel(/Jadikan jabatan utama/).uncheck()
  await sheet.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByText('Manajer HR ditambahkan.')).toBeVisible()
  await expect(page.getByText('Rangkap')).toBeVisible()

  await page.getByRole('button', { name: 'Akhiri jabatan Manajer HR' }).click()
  sheet = page.getByRole('dialog', { name: 'Akhiri jabatan Manajer HR?' })
  await sheet.getByRole('button', { name: 'Akhiri' }).click()
  await expect(page.getByText('Jabatan Manajer HR diakhiri.')).toBeVisible()
})

test('ending an employment reassigns the reports, and the person loses the company', async ({
  page,
  api,
}) => {
  // Siti manages Dewi: the API asks for a new manager first.
  await page.goto(`/df/people/${employeeIds.siti}`)
  await page.getByRole('button', { name: 'Akhiri kepegawaian' }).first().click()
  const sheet = page.getByRole('dialog', { name: 'Akhiri kepegawaian Siti Rahma' })
  await sheet.getByLabel(/^Alasan/).selectOption('resigned')
  await sheet.getByRole('button', { name: 'Akhiri kepegawaian' }).click()
  await expect(sheet.getByRole('alert')).toContainText(
    'Siti Rahma masih memiliki 1 bawahan langsung.',
  )
  await sheet.getByRole('button', { name: 'Akhiri kepegawaian' }).click()
  await expect(sheet.getByText('Pilih atasan baru untuk bawahan langsungnya.')).toBeVisible()

  await sheet
    .getByRole('group', { name: 'Atasan baru' })
    .getByRole('button', { name: 'Pilih pegawai' })
    .click()
  const picker = page.getByRole('dialog', { name: 'Atasan baru' })
  await expect(picker).toContainText('Bawahan langsung Siti Rahma tidak ditampilkan')
  // Dewi reports to Siti: picking her would create a cycle, so she is left out.
  await expect(picker.getByRole('button', { name: /Andi Wijaya/ })).toBeVisible()
  await expect(picker.getByRole('button', { name: /Dewi Lestari/ })).toHaveCount(0)
  expect(
    api
      .requestsTo('GET', '/api/v1/employees')
      .some((entry) => entry.search.includes(`managerEmployeeId=${employeeIds.siti}`)),
  ).toBe(true)
  await picker.getByRole('button', { name: /Andi Wijaya/ }).click()
  await sheet.getByRole('button', { name: 'Akhiri kepegawaian' }).click()
  await expect(page.getByText('Kepegawaian Siti Rahma diakhiri.')).toBeVisible()
  await expect(page.getByText(/Kepegawaian ini telah berakhir/)).toBeVisible()
  const dewi = api.employees.get(ids.df)?.find((employee) => employee.id === employeeIds.dewi)
  expect(dewi?.managerEmployeeId).toBe(employeeIds.andi)

  // Dewi only works for DF and holds no role there: ending her employment removes DF.
  await page.goto(`/df/people/${employeeIds.dewi}`)
  await page.getByRole('button', { name: 'Akhiri kepegawaian' }).first().click()
  const dewiSheet = page.getByRole('dialog', { name: 'Akhiri kepegawaian Dewi Lestari' })
  await dewiSheet.getByLabel(/^Alasan/).selectOption('contract_ended')
  await dewiSheet.getByRole('button', { name: 'Akhiri kepegawaian' }).click()
  await expect(page.getByText('Kepegawaian Dewi Lestari diakhiri.')).toBeVisible()

  api.me = api.accounts['dewi@example.test'] ?? null
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Belum ada perusahaan' })).toBeVisible()
})

test('searches and filters the list', async ({ page }) => {
  await page.goto('/df/people')
  await expect(page.getByText('Joko Susilo')).toHaveCount(0)
  await page.getByLabel('Cari pegawai').fill('DF-003')
  await expect(page).toHaveURL(/q=DF-003/)
  await expect(page.getByText('Dewi Lestari').first()).toBeVisible()
  await expect(page.getByText('Andi Wijaya')).toHaveCount(0)
  await page.getByLabel('Cari pegawai').fill('')

  if (isDesktop(page)) {
    await page.getByRole('group', { name: 'Status' }).getByText('Berakhir', { exact: true }).click()
  } else {
    await page.getByRole('button', { name: 'Filter' }).click()
    const sheet = page.getByRole('dialog', { name: 'Filter' })
    await sheet
      .getByRole('group', { name: 'Status' })
      .getByText('Berakhir', { exact: true })
      .click()
    await sheet.getByRole('button', { name: 'Terapkan' }).click()
    await expect(page.getByRole('button', { name: /Status: Berakhir/ })).toBeVisible()
  }
  await expect(page).toHaveURL(/status=ended/)
  await expect(page.getByText('Joko Susilo').first()).toBeVisible()
  await openEmployee(page, 'Joko Susilo')
  await expect(page.getByText(/Kepegawaian ini telah berakhir/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Akhiri kepegawaian' })).toHaveCount(0)
})

test('an employee reads their own record; HR without the permission sees no access', async ({
  page,
  api,
}) => {
  api.me = meFixtures.member
  await page.goto('/df18/more')
  await page.getByRole('link', { name: /Data kepegawaian saya/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Data kepegawaian saya' })).toBeVisible()
  await expect(page.getByText('DF18-001')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Tambah jabatan' })).toHaveCount(0)

  const noPeople: MeResponse = {
    ...meFixtures.member,
    companies: meFixtures.member.companies.map((company) => ({ ...company, permissions: [] })),
  }
  api.me = noPeople
  await page.goto('/df18/people')
  await expect(page.getByText('Tidak ada akses')).toBeVisible()
})

test('someone without an employment record sees the empty state', async ({ page }) => {
  await page.goto('/df/more/employment')
  await expect(page.getByText('Belum ada data kepegawaian')).toBeVisible()
})

test('sets a department head from the employees', async ({ page, api }) => {
  await page.goto('/df/settings/departments')
  await page
    .getByRole('list', { name: 'Struktur departemen' })
    .getByRole('button', { name: /^Keuangan/ })
    .click()
  await page.getByRole('button', { name: 'Ubah atau pindahkan' }).click()
  const form = page.getByRole('dialog', { name: 'Ubah Keuangan' })
  await form
    .getByRole('group', { name: 'Kepala departemen' })
    .getByRole('button', { name: 'Pilih pegawai' })
    .click()
  await page
    .getByRole('dialog', { name: 'Kepala departemen' })
    .getByRole('button', { name: /Siti Rahma/ })
    .click()
  await form.getByRole('button', { name: 'Simpan' }).click()

  await expect(page.getByText('Perubahan Keuangan disimpan.')).toBeVisible()
  const finance = api.departments.get(ids.df)?.find((department) => department.code === 'FIN')
  expect(finance?.headEmployeeId).toBe(employeeIds.siti)
})
