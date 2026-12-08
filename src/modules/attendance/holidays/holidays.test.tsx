import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { meFixtures } from '@/test/fixtures'
import { dewiAccount } from '@/test/fixtures/employees'
import { setViewportWidth } from '@/test/media'
import { FAKE_YEAR, fakeHolidaysApi } from '@/test/msw/fake-holidays'
import { signedInAs } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'

const companyPath = `/df/settings/holidays?year=${FAKE_YEAR}`

describe('company holidays', () => {
  it('groups the year by month on mobile, with badges and the working-day reason', async () => {
    fakeHolidaysApi()
    renderRoute(companyPath)

    const december = await screen.findByRole('region', { name: `Desember ${FAKE_YEAR}` })
    const rows = within(december).getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent('Cuti Bersama Natal')
    expect(within(rows[0] as HTMLElement).getByText('Cuti bersama')).toBeVisible()
    expect(within(rows[0] as HTMLElement).getByText('Tetap bekerja')).toBeVisible()
    expect(rows[0]).toHaveTextContent('Alasan tetap bekerja: Gudang tetap beroperasi')
    expect(
      within(rows[0] as HTMLElement).getByRole('switch', {
        name: 'Diliburkan: Cuti Bersama Natal',
      }),
    ).not.toBeChecked()
    expect(
      within(screen.getByRole('region', { name: `Juni ${FAKE_YEAR}` })).getByText('Perusahaan'),
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'Tambah libur perusahaan' })).toBeVisible()
  })

  it('switches a national holiday off with a reason, and back on', async () => {
    const api = fakeHolidaysApi()
    const user = userEvent.setup()
    renderRoute(companyPath)

    const toggle = await screen.findByRole('switch', { name: 'Diliburkan: Hari Kemerdekaan RI' })
    await user.click(toggle)
    const dialog = await screen.findByRole('dialog', {
      name: 'Tetap bekerja pada Hari Kemerdekaan RI?',
    })
    await user.type(within(dialog).getByLabelText('Alasan (opsional)'), 'Proyek lapangan')
    await user.click(within(dialog).getByRole('button', { name: 'Tetap bekerja' }))

    await waitFor(() => expect(api.observances).toHaveLength(1))
    expect(api.observances[0]?.body).toEqual({ observed: false, reason: 'Proyek lapangan' })
    expect(
      await screen.findByText('Perusahaan tetap bekerja pada Hari Kemerdekaan RI.'),
    ).toBeVisible()
    await waitFor(() =>
      expect(
        screen.getByRole('switch', { name: 'Diliburkan: Hari Kemerdekaan RI' }),
      ).not.toBeChecked(),
    )

    await user.click(screen.getByRole('switch', { name: 'Diliburkan: Cuti Bersama Natal' }))
    await waitFor(() => expect(api.observances).toHaveLength(2))
    expect(api.observances[1]?.body).toEqual({ observed: true })
  })

  it('adds a company holiday over a range and explains a duplicate with its dates', async () => {
    const api = fakeHolidaysApi()
    const user = userEvent.setup()
    renderRoute(companyPath)

    await user.click(await screen.findByRole('button', { name: 'Tambah libur perusahaan' }))
    const form = await screen.findByRole('dialog', { name: 'Tambah libur perusahaan' })
    await user.type(within(form).getByLabelText(/Nama hari libur/), 'Ulang Tahun Perusahaan')
    await user.click(within(form).getByText('Rentang tanggal'))
    await user.type(within(form).getByLabelText(/Tanggal mulai/), `${FAKE_YEAR}-06-09`)
    await user.type(within(form).getByLabelText(/Tanggal selesai/), `${FAKE_YEAR}-06-11`)
    expect(within(form).getByText(/^3 hari/)).toBeVisible()
    await user.click(within(form).getByRole('button', { name: 'Simpan' }))

    expect(
      await within(form).findByText(
        `Sudah ada hari libur dengan nama ini pada Kamis, 10 Jun ${FAKE_YEAR}.`,
      ),
    ).toBeVisible()
    expect(api.creates[0]).toEqual({
      name: 'Ulang Tahun Perusahaan',
      startDate: `${FAKE_YEAR}-06-09`,
      endDate: `${FAKE_YEAR}-06-11`,
    })

    await user.clear(within(form).getByLabelText(/Nama hari libur/))
    await user.type(within(form).getByLabelText(/Nama hari libur/), 'Libur Lebaran Pabrik')
    await user.click(within(form).getByRole('button', { name: 'Simpan' }))
    expect(
      await screen.findByText('Libur Lebaran Pabrik sudah ditambahkan untuk 3 tanggal.'),
    ).toBeVisible()
  })

  it('refuses a range longer than 31 days before sending', async () => {
    const api = fakeHolidaysApi()
    const user = userEvent.setup()
    renderRoute(companyPath)

    await user.click(await screen.findByRole('button', { name: 'Tambah libur perusahaan' }))
    const form = await screen.findByRole('dialog', { name: 'Tambah libur perusahaan' })
    await user.type(within(form).getByLabelText(/Nama hari libur/), 'Libur panjang')
    await user.click(within(form).getByText('Rentang tanggal'))
    await user.type(within(form).getByLabelText(/Tanggal mulai/), `${FAKE_YEAR}-01-01`)
    await user.type(within(form).getByLabelText(/Tanggal selesai/), `${FAKE_YEAR}-02-01`)
    await user.click(within(form).getByRole('button', { name: 'Simpan' }))

    expect(await within(form).findByText('Rentang tanggal paling lama 31 hari.')).toBeVisible()
    expect(api.creates).toHaveLength(0)
  })

  it('shows a table with the observance on desktop', async () => {
    fakeHolidaysApi()
    setViewportWidth(1280)
    renderRoute(companyPath)

    const table = await screen.findByRole('table')
    expect(within(table).getAllByRole('row')).toHaveLength(7)
    expect(within(table).getByRole('columnheader', { name: 'Diliburkan' })).toBeVisible()
    expect(
      within(table).getByRole('button', { name: 'Tindakan untuk Ulang Tahun Perusahaan' }),
    ).toBeVisible()
  })

  it('is read-only for an employee who opens it by URL', async () => {
    fakeHolidaysApi()
    server.use(
      signedInAs({
        ...dewiAccount,
        companies: dewiAccount.companies.map((company) => ({
          ...company,
          permissions: [...company.permissions, 'attendance.holiday.read'],
        })),
      }),
    )
    renderRoute(companyPath)

    expect(
      await screen.findByText('Kamu bisa melihat kalender ini, tapi tidak bisa mengubahnya.'),
    ).toBeVisible()
    await screen.findByRole('region', { name: `Desember ${FAKE_YEAR}` })
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Tambah libur perusahaan' }),
    ).not.toBeInTheDocument()
  })

  it('moves between years with the year switcher', async () => {
    fakeHolidaysApi()
    const user = userEvent.setup()
    const { router } = renderRoute(companyPath)
    await screen.findByRole('region', { name: `Desember ${FAKE_YEAR}` })

    await user.click(screen.getByRole('button', { name: 'Tahun berikutnya' }))
    await waitFor(() => expect(router.state.location.search).toEqual({ year: FAKE_YEAR + 1 }))
    expect(await screen.findByText(`Belum ada hari libur di ${FAKE_YEAR + 1}`)).toBeVisible()
  })
})

describe('group holidays', () => {
  it('adds collective leave over a range', async () => {
    const api = fakeHolidaysApi()
    const user = userEvent.setup()
    renderRoute(`/group/holidays?year=${FAKE_YEAR}`)

    await screen.findByRole('region', { name: `Januari ${FAKE_YEAR}` })
    await user.click(screen.getByRole('button', { name: 'Tambah hari libur' }))
    const form = await screen.findByRole('dialog', { name: 'Tambah hari libur nasional' })
    await user.type(within(form).getByLabelText(/Nama hari libur/), 'Cuti Bersama Idulfitri')
    await user.click(within(form).getByText('Cuti bersama'))
    await user.click(within(form).getByText('Rentang tanggal'))
    await user.type(within(form).getByLabelText(/Tanggal mulai/), `${FAKE_YEAR}-03-08`)
    await user.type(within(form).getByLabelText(/Tanggal selesai/), `${FAKE_YEAR}-03-12`)
    await user.click(within(form).getByRole('button', { name: 'Simpan' }))

    expect(
      await screen.findByText('Cuti Bersama Idulfitri sudah ditambahkan untuk 5 tanggal.'),
    ).toBeVisible()
    expect(api.groupCreates[0]).toEqual({
      name: 'Cuti Bersama Idulfitri',
      type: 'collective_leave',
      startDate: `${FAKE_YEAR}-03-08`,
      endDate: `${FAKE_YEAR}-03-12`,
    })
    const march = await screen.findByRole('region', { name: `Maret ${FAKE_YEAR}` })
    expect(within(march).getAllByRole('listitem')).toHaveLength(5)
  })

  it('is closed to users without the national holiday permission', async () => {
    fakeHolidaysApi()
    server.use(signedInAs(meFixtures.companyAdmin))
    renderRoute('/group/holidays')
    expect(await screen.findByText('Tidak ada akses')).toBeVisible()
  })
})
