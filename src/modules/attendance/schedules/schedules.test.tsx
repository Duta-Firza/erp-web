import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { employeeIds } from '@/test/fixtures/employees'
import { scheduleIds } from '@/test/fixtures/schedules'
import { setViewportWidth } from '@/test/media'
import { fakeSchedulesApi } from '@/test/msw/fake-schedules'
import { renderRoute } from '@/test/render'

describe('work schedules', () => {
  it('lists schedules as cards on mobile, with the day summary and badges', async () => {
    fakeSchedulesApi()
    renderRoute('/df/settings/schedules')

    const list = await screen.findByRole('list', { name: 'Daftar jadwal kerja' })
    const rows = within(list).getAllByRole('link')
    expect(rows).toHaveLength(3)
    expect(rows[0]).toHaveTextContent('Reguler')
    expect(rows[0]).toHaveTextContent('Sen–Jum · 08:00–17:00 · 0 pegawai')
    expect(within(rows[0] as HTMLElement).getByText('Default')).toBeVisible()
    expect(rows[1]).toHaveTextContent('Sen–Jum · 8 jam, masuk paling lambat 10:00')
    expect(within(rows[1] as HTMLElement).getByText('Fleksibel')).toBeVisible()
    expect(rows[0]).toHaveAttribute('href', `/df/settings/schedules/${scheduleIds.regular}`)
  })

  it('creates a flexible schedule from the form', async () => {
    const api = fakeSchedulesApi()
    const user = userEvent.setup()
    renderRoute('/df/settings/schedules')

    await user.click(await screen.findByRole('button', { name: 'Tambah jadwal' }))
    const form = await screen.findByRole('dialog', { name: 'Tambah jadwal kerja' })
    await user.type(within(form).getByLabelText(/Nama jadwal/), 'Lapangan')
    await user.type(within(form).getByLabelText(/^Kode/), 'lap')
    await user.click(within(form).getByText('Fleksibel'))
    // Saturday becomes a working day of 4,5 hours; the other days keep 8 hours.
    await user.click(within(form).getByRole('switch', { name: 'Sabtu' }))
    const saturday = within(form).getByLabelText('Jam kerja Sabtu')
    await user.clear(saturday)
    await user.type(saturday, '4,5')
    await user.type(within(form).getByLabelText('Masuk paling lambat Senin'), '09:30')
    await user.click(within(form).getByRole('button', { name: 'Simpan' }))

    await waitFor(() => expect(api.creates).toHaveLength(1))
    const [created] = api.creates
    expect(created).toMatchObject({ name: 'Lapangan', code: 'LAP', type: 'flexible' })
    expect(created?.days[1]).toEqual({ working: true, requiredMinutes: 480, latestStart: '09:30' })
    expect(created?.days[6]).toEqual({ working: true, requiredMinutes: 270, latestStart: null })
    expect(created?.days[7]).toEqual({ working: false })
    expect(await screen.findByText('Lapangan sudah ditambahkan.')).toBeVisible()
  })

  it('explains an end time before the start time on that day', async () => {
    const api = fakeSchedulesApi()
    const user = userEvent.setup()
    renderRoute('/df/settings/schedules')

    await user.click(await screen.findByRole('button', { name: 'Tambah jadwal' }))
    const form = await screen.findByRole('dialog', { name: 'Tambah jadwal kerja' })
    await user.type(within(form).getByLabelText(/Nama jadwal/), 'Pagi')
    await user.type(within(form).getByLabelText(/^Kode/), 'PG')
    const end = within(form).getByLabelText('Pulang Rabu')
    await user.clear(end)
    await user.type(end, '07:00')
    await user.click(within(form).getByRole('button', { name: 'Simpan' }))

    expect(await within(form).findByText('Jam pulang harus setelah jam masuk.')).toBeVisible()
    expect(end).toHaveAttribute('aria-invalid', 'true')
    expect(api.creates).toHaveLength(0)
  })

  it('assigns a schedule to employees and explains the ones skipped', async () => {
    const api = fakeSchedulesApi()
    const user = userEvent.setup()
    setViewportWidth(1280)
    renderRoute(`/df/settings/schedules?schedule=${scheduleIds.warehouse}`)

    const panel = await screen.findByRole('complementary', { name: 'Detail jadwal' })
    await within(panel).findByRole('heading', { name: 'Shift Gudang' })
    await user.click(within(panel).getByRole('tab', { name: 'Pegawai' }))
    await user.click(within(panel).getByRole('button', { name: 'Tetapkan ke pegawai' }))

    const picker = await screen.findByRole('dialog', { name: 'Tetapkan Shift Gudang' })
    await user.click(await within(picker).findByRole('checkbox', { name: 'Pilih Siti Rahma' }))
    await user.click(within(picker).getByRole('checkbox', { name: 'Pilih Dewi Lestari' }))
    await user.click(within(picker).getByRole('button', { name: 'Lanjut' }))

    const sheet = await screen.findByRole('dialog', { name: 'Mulai berlaku' })
    const date = within(sheet).getByLabelText(/Tanggal mulai/)
    await user.clear(date)
    await user.type(date, '2025-01-06')
    expect(within(sheet).getByText(/Tanggal ini sudah lewat/)).toBeVisible()
    await user.click(within(sheet).getByRole('button', { name: 'Tetapkan' }))

    const result = await screen.findByRole('dialog', {
      name: 'Sebagian pegawai belum ditetapkan',
    })
    expect(result).toHaveAccessibleDescription('1 pegawai ditetapkan. 1 pegawai dilewati:')
    expect(
      within(result).getByText('DF-003 · Tanggal mulai sebelum tanggal bergabung'),
    ).toBeVisible()
    expect(api.assigns[0]).toEqual({
      employeeIds: [employeeIds.siti, employeeIds.dewi],
      effectiveFrom: '2025-01-06',
    })
  })

  it('refuses to archive a schedule employees still use, with the reason', async () => {
    fakeSchedulesApi()
    const user = userEvent.setup()
    renderRoute(`/df/settings/schedules/${scheduleIds.flexible}`)

    await screen.findByRole('heading', { level: 1, name: 'Fleksibel Kantor' })
    await user.click(screen.getByRole('button', { name: 'Tindakan untuk Fleksibel Kantor' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Arsipkan' }))
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Arsipkan' }),
    )
    expect(await screen.findByText(/masih dipakai pegawai sekarang atau nanti/)).toBeVisible()
  })
})
