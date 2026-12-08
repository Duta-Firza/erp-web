import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { ids, meFixtures } from '@/test/fixtures'
import { setViewportWidth } from '@/test/media'
import { fakeCompaniesApi } from '@/test/msw/fake-companies'
import { signedInAs } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'

describe('companies list', () => {
  it('shows the companies as cards on mobile', async () => {
    fakeCompaniesApi()
    renderRoute('/group/companies')

    const list = await screen.findByRole('list', { name: 'Daftar perusahaan' })
    const rows = within(list).getAllByRole('link')
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining('Duta Firza'),
      expect.stringContaining('Duta Firza 18'),
      expect.stringContaining('Duta Firza Teknik'),
    ])
    expect(rows[1]).toHaveAttribute('href', `/group/companies/${ids.df18}`)
    expect(within(rows[1] as HTMLElement).getByText('Aktif')).toBeVisible()
  })

  it('searches and keeps the search in the URL', async () => {
    fakeCompaniesApi()
    const user = userEvent.setup()
    const { router } = renderRoute('/group/companies')
    await screen.findByRole('list', { name: 'Daftar perusahaan' })

    await user.type(screen.getByLabelText('Cari perusahaan'), 'teknik')

    await waitFor(() => expect(router.state.location.search).toEqual({ q: 'teknik' }))
    await waitFor(() =>
      expect(
        within(screen.getByRole('list', { name: 'Daftar perusahaan' })).getAllByRole('link'),
      ).toHaveLength(1),
    )
  })

  it('filters by status in the filter sheet and shows the active filter as a chip', async () => {
    const api = fakeCompaniesApi()
    api.companies[2] = {
      ...(api.companies[2] as (typeof api.companies)[number]),
      status: 'archived',
    }
    const user = userEvent.setup()
    const { router } = renderRoute('/group/companies')
    await screen.findByRole('list', { name: 'Daftar perusahaan' })

    await user.click(screen.getByRole('button', { name: 'Filter' }))
    const sheet = await screen.findByRole('dialog', { name: 'Filter' })
    await user.click(within(sheet).getByRole('radio', { name: 'Diarsipkan' }))
    await user.click(within(sheet).getByRole('button', { name: 'Terapkan' }))

    await waitFor(() => expect(router.state.location.search).toEqual({ status: 'archived' }))
    expect(await screen.findByRole('button', { name: /Status: Diarsipkan/ })).toBeVisible()
    await waitFor(() =>
      expect(
        within(screen.getByRole('list', { name: 'Daftar perusahaan' })).getAllByRole('link'),
      ).toHaveLength(1),
    )

    await user.click(screen.getByRole('button', { name: /Status: Diarsipkan/ }))
    await waitFor(() => expect(router.state.location.search).toEqual({}))
  })

  it('shows a table with a status filter on desktop', async () => {
    setViewportWidth(1280)
    fakeCompaniesApi()
    const user = userEvent.setup()
    const { router } = renderRoute('/group/companies')

    const table = await screen.findByRole('table')
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual(['Kode', 'Nama tampilan · Nama resmi', 'Induk', 'Zona waktu', 'Status'])
    expect(within(table).getByText('PT Duta Firza Teknik')).toBeVisible()
    expect(within(table).getByText('WITA')).toBeVisible()

    await user.selectOptions(screen.getByLabelText('Status'), 'active')
    await waitFor(() => expect(router.state.location.search).toEqual({ status: 'active' }))
  })

  it('says when no company matches', async () => {
    fakeCompaniesApi()
    renderRoute('/group/companies?q=zzz')

    expect(await screen.findByText('Hmm, belum ketemu perusahaan yang cocok.')).toBeVisible()
  })

  it('shows the no-access state to a company admin', async () => {
    server.use(signedInAs(meFixtures.companyAdmin))
    renderRoute('/group/companies')

    expect(await screen.findByText('Tidak ada akses')).toBeVisible()
  })
})

describe('create company', () => {
  it('creates a company and opens it', async () => {
    const api = fakeCompaniesApi()
    const user = userEvent.setup()
    const { router } = renderRoute('/group/companies')
    await screen.findByRole('list', { name: 'Daftar perusahaan' })

    await user.click(screen.getByRole('button', { name: 'Tambah perusahaan' }))
    const dialog = await screen.findByRole('dialog', { name: 'Tambah perusahaan' })
    await user.type(within(dialog).getByLabelText(/^Kode/), 'dsai')
    await user.type(within(dialog).getByLabelText(/^Nama resmi/), 'PT Duta Sinergi AI')
    await user.type(within(dialog).getByLabelText(/^Nama tampilan/), 'DSAI')
    await user.selectOptions(within(dialog).getByLabelText(/^Perusahaan induk/), ids.df)
    await user.type(within(dialog).getByLabelText(/^NPWP/), '01.234.567.8-901.111')
    await user.click(within(dialog).getByRole('button', { name: 'Simpan' }))

    expect(await screen.findByText('Sip, DSAI sudah ditambahkan.')).toBeVisible()
    expect(api.creates).toEqual([
      {
        code: 'DSAI',
        legalName: 'PT Duta Sinergi AI',
        displayName: 'DSAI',
        parentCompanyId: ids.df,
        brandColor: null,
        address: null,
        taxId: '012345678901111',
      },
    ])
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/group\/companies\/.+/))
    expect(await screen.findByRole('heading', { level: 1, name: 'DSAI' })).toBeVisible()
  })

  it('validates the fields before calling the API', async () => {
    const api = fakeCompaniesApi()
    const user = userEvent.setup()
    renderRoute('/group/companies')
    await screen.findByRole('list', { name: 'Daftar perusahaan' })

    await user.click(screen.getByRole('button', { name: 'Tambah perusahaan' }))
    const dialog = await screen.findByRole('dialog', { name: 'Tambah perusahaan' })
    await user.type(within(dialog).getByLabelText(/^Kode/), '1X')
    await user.type(within(dialog).getByLabelText(/^NPWP/), '123')
    await user.type(within(dialog).getByLabelText(/^Warna merek/), 'green')
    await user.click(within(dialog).getByRole('button', { name: 'Simpan' }))

    expect(
      await within(dialog).findByText('Gunakan 2–10 huruf kapital atau angka, diawali huruf.'),
    ).toBeVisible()
    expect(within(dialog).getByText('NPWP harus 15 atau 16 digit.')).toBeVisible()
    expect(within(dialog).getByText('Gunakan format #RRGGBB, misalnya #16A34A.')).toBeVisible()
    expect(within(dialog).getAllByText('Isian ini wajib diisi.')).toHaveLength(2)
    expect(api.creates).toEqual([])
  })

  it.each([
    ['DF18', 'Kode ini sudah dipakai perusahaan lain.'],
    ['ADMIN', 'Kode ini dicadangkan oleh sistem. Pilih kode lain.'],
  ])('shows the API error for code %s under the code field', async (code, message) => {
    fakeCompaniesApi()
    const user = userEvent.setup()
    renderRoute('/group/companies')
    await screen.findByRole('list', { name: 'Daftar perusahaan' })

    await user.click(screen.getByRole('button', { name: 'Tambah perusahaan' }))
    const dialog = await screen.findByRole('dialog', { name: 'Tambah perusahaan' })
    await user.type(within(dialog).getByLabelText(/^Kode/), code)
    await user.type(within(dialog).getByLabelText(/^Nama resmi/), 'PT Contoh')
    await user.type(within(dialog).getByLabelText(/^Nama tampilan/), 'Contoh')
    await user.click(within(dialog).getByRole('button', { name: 'Simpan' }))

    expect(await within(dialog).findByText(message)).toBeVisible()
    expect(within(dialog).getByLabelText(/^Kode/)).toHaveAttribute('aria-invalid', 'true')
  })
})

describe('company detail', () => {
  it('shows the profile with the formatted NPWP and the child companies', async () => {
    fakeCompaniesApi()
    renderRoute(`/group/companies/${ids.df}`)

    expect(await screen.findByRole('heading', { level: 1, name: 'Duta Firza' })).toBeVisible()
    expect(screen.getByText('01.234.567.8-901.000')).toBeVisible()
    expect(screen.getByRole('link', { name: 'DFT · Duta Firza Teknik' })).toHaveAttribute(
      'href',
      `/group/companies/${ids.dft}`,
    )
    expect(screen.getByRole('tab', { name: 'Profil' })).toHaveAttribute('aria-selected', 'true')
  })

  it('edits a company, sending only the changed fields', async () => {
    const api = fakeCompaniesApi()
    const user = userEvent.setup()
    renderRoute(`/group/companies/${ids.df18}`)
    await screen.findByRole('heading', { level: 1, name: 'Duta Firza 18' })

    await user.click(screen.getByRole('button', { name: 'Tindakan lainnya' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Ubah' }))
    const dialog = await screen.findByRole('dialog', { name: 'Ubah Duta Firza 18' })
    expect(within(dialog).getByText('Kode tidak bisa diubah.')).toBeVisible()
    const displayName = within(dialog).getByLabelText(/^Nama tampilan/)
    await user.clear(displayName)
    await user.type(displayName, 'DF Delapan Belas')
    await user.click(within(dialog).getByRole('button', { name: 'Simpan' }))

    expect(await screen.findByText('Perubahan sudah disimpan.')).toBeVisible()
    expect(api.updates).toEqual([{ displayName: 'DF Delapan Belas' }])
    expect(await screen.findByRole('heading', { level: 1, name: 'DF Delapan Belas' })).toBeVisible()
  })

  it('archives after the code is typed, then unarchives', async () => {
    const api = fakeCompaniesApi()
    const user = userEvent.setup()
    renderRoute(`/group/companies/${ids.df18}`)
    await screen.findByRole('heading', { level: 1, name: 'Duta Firza 18' })

    await user.click(screen.getByRole('button', { name: 'Tindakan lainnya' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Arsipkan' }))
    const confirm = await screen.findByRole('alertdialog', { name: 'Arsipkan Duta Firza 18?' })
    const archive = within(confirm).getByRole('button', { name: 'Arsipkan' })
    expect(archive).toBeDisabled()
    await user.type(within(confirm).getByLabelText(/Ketik kode perusahaan/), 'df18')
    expect(archive).toBeEnabled()
    await user.click(archive)

    expect(await screen.findByText('Duta Firza 18 diarsipkan.')).toBeVisible()
    expect(api.archives).toEqual([{ confirmCode: 'DF18' }])
    expect(await screen.findByText(/Perusahaan ini diarsipkan\./)).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Tindakan lainnya' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Aktifkan kembali' }))
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Aktifkan kembali',
      }),
    )
    expect(await screen.findByText('Duta Firza 18 aktif kembali.')).toBeVisible()
  })

  it('shows the edit and archive buttons in the header from 768px', async () => {
    setViewportWidth(1280)
    fakeCompaniesApi()
    renderRoute(`/group/companies/${ids.df18}`)
    await screen.findByRole('heading', { level: 1, name: 'Duta Firza 18' })

    expect(screen.getByRole('button', { name: 'Ubah' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Arsipkan' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Tindakan lainnya' })).toBeNull()
  })

  it('says when the company does not exist', async () => {
    fakeCompaniesApi()
    renderRoute('/group/companies/01938000-0000-7000-8000-00000000ffff')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Perusahaan tidak ditemukan.' }),
    ).toBeVisible()
  })
})

describe('company admins', () => {
  it('assigns a Company Admin from the user search', async () => {
    const api = fakeCompaniesApi()
    const user = userEvent.setup()
    renderRoute(`/group/companies/${ids.df18}?tab=admins`)
    expect(await screen.findByText('Siti Rahma')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Tetapkan admin' }))
    const dialog = await screen.findByRole('dialog', { name: 'Tetapkan Admin Perusahaan' })
    await user.click(await within(dialog).findByRole('button', { name: /Budi Santoso/ }))

    expect(
      await screen.findByText('Budi Santoso sekarang Admin Perusahaan Duta Firza 18.'),
    ).toBeVisible()
    expect(api.assigns).toEqual([{ userId: ids.employee }])
  })

  it('warns before removing the last Company Admin', async () => {
    const api = fakeCompaniesApi()
    const user = userEvent.setup()
    renderRoute(`/group/companies/${ids.df18}?tab=admins`)
    await screen.findByText('Siti Rahma')

    await user.click(
      screen.getByRole('button', { name: 'Cabut peran Admin Perusahaan dari Siti Rahma' }),
    )
    const confirm = await screen.findByRole('alertdialog', {
      name: 'Cabut peran Admin Perusahaan?',
    })
    expect(confirm).toHaveTextContent('Siti Rahma adalah Admin Perusahaan terakhir.')
    await user.click(within(confirm).getByRole('button', { name: 'Cabut' }))

    expect(await screen.findByText('Peran Admin Perusahaan dicabut dari Siti Rahma.')).toBeVisible()
    expect(api.removals).toEqual([ids.companyAdmin])
    expect(await screen.findByText('Belum ada Admin Perusahaan')).toBeVisible()
  })

  it('switches tabs through the URL', async () => {
    fakeCompaniesApi()
    const user = userEvent.setup()
    const { router } = renderRoute(`/group/companies/${ids.df18}`)
    await screen.findByRole('heading', { level: 1, name: 'Duta Firza 18' })

    await user.click(screen.getByRole('tab', { name: 'Admin' }))

    await waitFor(() => expect(router.state.location.search).toEqual({ tab: 'admins' }))
    expect(await screen.findByText('Siti Rahma')).toBeVisible()
  })
})
