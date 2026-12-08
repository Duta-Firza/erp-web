import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createMemoryQueueStore,
  setClockQueueStore,
} from '@/modules/attendance/offline/queue-store'
import { meFixtures } from '@/test/fixtures'
import { eventFixture } from '@/test/fixtures/attendance'
import { dayLeaveFixture } from '@/test/fixtures/attendance-days'
import { type FakePosition, fakeGeolocation } from '@/test/geolocation'
import { clockProblem, fakeClockApi } from '@/test/msw/fake-clock'
import { signedInAs } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'

/** Near "Kantor Pusat Jakarta" (radius 100 m): about 33 m north of it. */
const atHq: FakePosition = { latitude: -6.175092, longitude: 106.827153, accuracy: 12 }
/** About 3 km away from every DF location. */
const outside: FakePosition = { latitude: -6.2, longitude: 106.84, accuracy: 15 }

let uninstall: (() => void) | undefined
function geolocation(answer: FakePosition) {
  const fake = fakeGeolocation(answer)
  uninstall = fake.uninstall
  return fake
}

afterEach(() => {
  setClockQueueStore(createMemoryQueueStore())
  uninstall?.()
  uninstall = undefined
})

async function todayCard() {
  return screen.findByRole('region', { name: 'Hari ini' })
}

describe('Today card', () => {
  it('is hidden for a member without an employment', async () => {
    renderRoute('/df')
    await screen.findByRole('heading', { level: 1, name: 'Beranda' })
    await waitFor(() => expect(screen.getByText('Segera hadir')).toBeVisible())
    expect(screen.queryByRole('heading', { name: 'Hari ini' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Absen Masuk' })).not.toBeInTheDocument()
  })

  it('shows the schedule, the state and where the location comes from', async () => {
    fakeClockApi()
    renderRoute('/df')
    const card = await todayCard()
    expect(within(card).getByText('Jadwal 08:00–17:00')).toBeVisible()
    expect(within(card).getByText('Belum absen masuk')).toBeVisible()
    expect(
      within(card).getByText('Lokasimu hanya diambil saat kamu menekan tombol absen.'),
    ).toBeVisible()
    expect(within(card).getByRole('button', { name: 'Absen Masuk' })).toBeEnabled()
  })

  it('asks for consent first, then sends the position with an idempotency key', async () => {
    const api = fakeClockApi({ today: { consent: { required: true, version: 1 } } })
    const geo = geolocation(atHq)
    const user = userEvent.setup()
    renderRoute('/df')
    const card = await todayCard()

    await user.click(within(card).getByRole('button', { name: 'Absen Masuk' }))
    const consent = await screen.findByRole('dialog', { name: 'Sebelum absen pertama' })
    expect(within(consent).getByText(/disimpan selama 365 hari/)).toBeVisible()
    await user.click(within(consent).getByRole('button', { name: 'Saya mengerti' }))

    await waitFor(() => expect(api.sent).toHaveLength(1))
    expect(api.consents).toEqual([{ version: 1 }])
    expect(geo.state.requests[0]).toEqual({
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: 15000,
    })
    const [sent] = api.sent
    expect(sent?.key).toMatch(/^[0-9a-f-]{36}$/)
    expect(sent?.body).toMatchObject({
      kind: 'in',
      location: { latitude: -6.175092, longitude: 106.827153, accuracyM: 12 },
    })
    expect(
      await screen.findByText(/^Absen masuk tercatat pukul .* · Di Kantor Pusat Jakarta · 33 m$/),
    ).toBeVisible()
    expect(within(card).getByRole('button', { name: 'Absen Pulang' })).toBeVisible()
    expect(within(card).getByText(/^Absen masuk pukul/)).toBeVisible()
    expect(within(card).getByText('Akurasi ±12 m · Di Kantor Pusat Jakarta · 33 m')).toBeVisible()
    const events = within(card).getByRole('list')
    expect(within(events).getByText('Di Kantor Pusat Jakarta · 33 m')).toBeVisible()
  })

  it('asks for a required note and sends again with the same key', async () => {
    const api = fakeClockApi({
      today: {
        policy: {
          requireLocation: true,
          accuracyThresholdM: 100,
          noteRequiredWhenFlagged: true,
          locationMode: 'flag',
          locationRetentionDays: 365,
          allowOffline: true,
          offlineMaxAgeHours: 72,
        },
      },
    })
    geolocation(outside)
    const user = userEvent.setup()
    renderRoute('/df')
    const card = await todayCard()

    await user.click(within(card).getByRole('button', { name: 'Absen Masuk' }))
    const sheet = await screen.findByRole('dialog', { name: 'Catatan wajib diisi' })
    expect(sheet).toHaveAccessibleDescription(/Di luar lokasi/)
    await user.type(within(sheet).getByRole('textbox', { name: /^Catatan/ }), 'Kunjungan klien')
    await user.click(within(sheet).getByRole('button', { name: 'Kirim absen' }))

    await waitFor(() => expect(api.sent).toHaveLength(2))
    const [first, second] = api.sent
    expect(second?.key).toBe(first?.key)
    expect(second?.body).toEqual({ ...first?.body, note: 'Kunjungan klien' })
    expect(
      await screen.findByText(
        /^Absen masuk tercatat .* Di luar lokasi kerja · \d+,\d km dari Kantor Pusat Jakarta$/,
      ),
    ).toBeVisible()
    expect(within(card).getByText('Catatan: Kunjungan klien')).toBeVisible()
  })

  it('offers to try again or send anyway when the accuracy is low', async () => {
    const api = fakeClockApi()
    geolocation({ ...atHq, accuracy: 250 })
    const user = userEvent.setup()
    renderRoute('/df')
    const card = await todayCard()

    await user.click(within(card).getByRole('button', { name: 'Absen Masuk' }))
    const sheet = await screen.findByRole('dialog', { name: 'Akurasi lokasi ±250 m' })
    expect(api.sent).toHaveLength(0)
    await user.click(within(sheet).getByRole('button', { name: 'Tetap kirim' }))

    await waitFor(() => expect(api.sent).toHaveLength(1))
    expect(api.sent[0]?.body.location?.accuracyM).toBe(250)
    const events = await within(card).findByRole('list')
    expect(within(events).getByText('Akurasi rendah')).toBeVisible()
  })

  it('explains how to allow location and sends nothing when it is required', async () => {
    const api = fakeClockApi()
    geolocation({ error: 1 })
    const user = userEvent.setup()
    renderRoute('/df')
    const card = await todayCard()

    await user.click(within(card).getByRole('button', { name: 'Absen Masuk' }))
    const help = await screen.findByRole('dialog', { name: 'Izinkan akses lokasi' })
    expect(within(help).getByText(/absenmu belum dikirim/)).toBeVisible()
    expect(within(help).getByRole('heading', { name: 'iPhone (Safari)' })).toBeVisible()
    expect(api.sent).toHaveLength(0)
    await user.click(within(help).getByRole('button', { name: 'Selesai' }))
    expect(within(card).getByText('Akses lokasi ditolak.')).toBeVisible()
    expect(within(card).getByRole('button', { name: 'Cara mengizinkan lokasi' })).toBeVisible()
  })

  it('sends without coordinates when the company does not require a location', async () => {
    const api = fakeClockApi({
      today: {
        policy: {
          requireLocation: false,
          accuracyThresholdM: 100,
          noteRequiredWhenFlagged: false,
          locationMode: 'flag',
          locationRetentionDays: 365,
          allowOffline: true,
          offlineMaxAgeHours: 72,
        },
      },
    })
    geolocation({ error: 3 })
    const user = userEvent.setup()
    renderRoute('/df')
    const card = await todayCard()

    await user.click(within(card).getByRole('button', { name: 'Absen Masuk' }))
    await waitFor(() => expect(api.sent).toHaveLength(1))
    expect(api.sent[0]?.body.location).toBeNull()
    expect(
      await within(card).findByText(
        'Lokasi tidak ditemukan dalam 15 detik. Absen dikirim tanpa lokasi.',
      ),
    ).toBeVisible()
    expect(
      within(within(card).getByRole('list')).getByText('Tanpa lokasi', { selector: 'p' }),
    ).toBeVisible()
  })

  it('says when clock-in opens when it is too early', async () => {
    fakeClockApi({
      respond: () => clockProblem(422, 'CLOCK_IN_TOO_EARLY', { opensAt: '2026-12-03T23:00:00Z' }),
    })
    geolocation(atHq)
    const user = userEvent.setup()
    renderRoute('/df')
    const card = await todayCard()

    await user.click(within(card).getByRole('button', { name: 'Absen Masuk' }))
    expect(await within(card).findByRole('alert')).toHaveTextContent(
      'Absen masuk baru dibuka pukul 06.00.',
    )
  })

  it('shows a holiday and that clocking in is still recorded', async () => {
    fakeClockApi({
      today: {
        holiday: { id: 'h', name: 'Hari Raya Natal', type: 'national', scope: 'group' },
        expectedToWork: false,
      },
    })
    renderRoute('/df')
    const card = await todayCard()
    expect(within(card).getByText('Libur: Hari Raya Natal')).toBeVisible()
    expect(within(card).getByText('Hari ini libur. Absen tetap dicatat.')).toBeVisible()
  })

  it('says the employee is on leave today and keeps the clock available (ATT-13)', async () => {
    fakeClockApi({
      today: {
        expectedToWork: false,
        leave: dayLeaveFixture(),
      },
    })
    renderRoute('/df')
    const card = await todayCard()
    expect(
      within(card).getByText('Hari ini kamu cuti (Cuti tahunan). Absen tetap dicatat.'),
    ).toBeVisible()
    expect(within(card).queryByText('Hari ini libur. Absen tetap dicatat.')).not.toBeInTheDocument()
    expect(within(card).getByRole('button', { name: 'Absen Masuk' })).toBeEnabled()
  })

  it('moves the start of a fixed day to its midpoint on a morning leave (ATT-13)', async () => {
    fakeClockApi({ today: { leave: dayLeaveFixture({ portion: 'first_half' }) } })
    renderRoute('/df')
    const card = await todayCard()
    expect(
      within(card).getByText('Cuti setengah hari (pagi). Jam kerjamu mulai 12:30.'),
    ).toBeVisible()
    expect(within(card).getByText('Cuti tahunan')).toBeVisible()
  })

  it('moves the end of a fixed day to its midpoint on an afternoon leave (ATT-13)', async () => {
    fakeClockApi({ today: { leave: dayLeaveFixture({ portion: 'second_half' }) } })
    renderRoute('/df')
    const card = await todayCard()
    expect(
      within(card).getByText('Cuti setengah hari (siang). Jam kerjamu selesai 12:30.'),
    ).toBeVisible()
  })

  it('lists incomplete days of the last week, linking to the correction form (ATT-11, ATT-12)', async () => {
    fakeClockApi({ today: { incompleteDays: [{ date: '2026-11-27' }, { date: '2026-12-01' }] } })
    renderRoute('/df')
    const card = await todayCard()
    const days = within(card).getByRole('list', { name: 'Hari yang tidak lengkap' })
    const link = within(days).getByRole('link', {
      name: 'Absensi 1 Des 2026 tidak lengkap: tidak ada absen pulang. Ajukan koreksi.',
    })
    expect(link).toHaveAttribute('href', '/df/attendance/corrections/new?date=2026-12-01')
    expect(within(days).getAllByRole('link')).toHaveLength(2)
  })

  it('offers clock-out after a clock-in, with the event listed', async () => {
    const event = eventFixture({
      id: '01938000-0000-7000-8000-000000007100',
      kind: 'in',
      occurredAt: '2026-12-03T01:02:00Z',
      location: { latitude: -6.175092, longitude: 106.827153, accuracyM: 10 },
      nearestLocation: { id: 'x', code: 'JKT-HQ', name: 'Kantor Pusat Jakarta' },
      distanceM: 33,
      withinLocation: true,
    })
    fakeClockApi({ today: { state: 'clocked_in', openEvent: event, events: [event] } })
    renderRoute('/df')
    const card = await todayCard()
    expect(within(card).getByText('Absen masuk pukul 08.02')).toBeVisible()
    expect(within(card).getByRole('button', { name: 'Absen Pulang' })).toBeVisible()
    expect(within(card).getByText('08.02')).toBeVisible()
    expect(within(card).getByRole('button', { name: 'Lihat peta' })).toBeVisible()
  })

  it('keeps the button usable offline when the company accepts offline events', async () => {
    fakeClockApi()
    renderRoute('/df')
    const card = await todayCard()
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    act(() => {
      window.dispatchEvent(new Event('offline'))
    })
    const button = within(card).getByRole('button', { name: 'Absen Masuk' })
    expect(button).toBeEnabled()
    expect(button).toHaveAccessibleDescription(/Absenmu akan dikirim begitu online lagi/)
    online.mockRestore()
  })

  it('disables the button with a notice offline when offline events are not allowed', async () => {
    fakeClockApi({
      today: {
        policy: {
          requireLocation: true,
          accuracyThresholdM: 100,
          noteRequiredWhenFlagged: false,
          locationMode: 'flag',
          locationRetentionDays: 365,
          allowOffline: false,
          offlineMaxAgeHours: 72,
        },
      },
    })
    renderRoute('/df')
    const card = await todayCard()
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    act(() => {
      window.dispatchEvent(new Event('offline'))
    })
    const button = within(card).getByRole('button', { name: 'Absen Masuk' })
    expect(button).toBeDisabled()
    expect(button).toHaveAccessibleDescription(/Absen bisa dilakukan begitu perangkatmu terhubung/)
    online.mockRestore()
  })
})

describe('Today card offline (ATT-06)', () => {
  it('queues a clock-in offline and sends it with the same key once online', async () => {
    const api = fakeClockApi()
    geolocation(atHq)
    server.use(signedInAs(meFixtures.companyAdmin))
    const user = userEvent.setup()
    renderRoute('/df')
    const card = await todayCard()
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    act(() => {
      window.dispatchEvent(new Event('offline'))
    })

    await user.click(within(card).getByRole('button', { name: 'Absen Masuk' }))
    expect(
      await screen.findByText('Absenmu disimpan di perangkat dan akan dikirim begitu online lagi.'),
    ).toBeVisible()
    expect(await within(card).findByText('Menunggu dikirim')).toBeVisible()
    expect(within(card).getByRole('button', { name: 'Absen Pulang' })).toBeVisible()
    expect(api.sent).toHaveLength(0)

    online.mockReturnValue(true)
    act(() => {
      window.dispatchEvent(new Event('online'))
    })
    await waitFor(() => expect(api.sent).toHaveLength(1))
    expect(api.sent[0]?.key).toMatch(/^[0-9a-f-]{36}$/)
    expect(api.sent[0]?.body).toMatchObject({
      kind: 'in',
      source: 'offline',
      location: { latitude: -6.175092, longitude: 106.827153, accuracyM: 12 },
    })
    expect(typeof api.sent[0]?.body.clockOffsetMs).toBe('number')
    expect(await screen.findByText('1 absen offline sudah terkirim.')).toBeVisible()
    await waitFor(() =>
      expect(within(card).queryByText('Menunggu dikirim')).not.toBeInTheDocument(),
    )
    expect(within(within(card).getByRole('list')).getByText('Offline')).toBeVisible()
    online.mockRestore()
  })

  it('lists a refused offline event under "Tidak terkirim" until it is closed', async () => {
    fakeClockApi({
      respond: ({ body }) =>
        body.source === 'offline' ? clockProblem(409, 'OFFLINE_EVENT_CONFLICT') : undefined,
    })
    geolocation(atHq)
    server.use(signedInAs(meFixtures.companyAdmin))
    const user = userEvent.setup()
    renderRoute('/df')
    const card = await todayCard()
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    act(() => {
      window.dispatchEvent(new Event('offline'))
    })
    await user.click(within(card).getByRole('button', { name: 'Absen Masuk' }))
    await within(card).findByText('Menunggu dikirim')

    online.mockReturnValue(true)
    act(() => {
      window.dispatchEvent(new Event('online'))
    })
    const notice = await within(card).findByRole('region', { name: '1 absen tidak terkirim' })
    expect(notice).toHaveTextContent(/Masuk: Urutan absen masuk dan pulang tidak sesuai/)
    expect(within(card).getByRole('button', { name: 'Absen Masuk' })).toBeVisible()
    await user.click(within(notice).getByRole('button', { name: 'Tutup' }))
    await waitFor(() =>
      expect(within(card).queryByRole('region', { name: /tidak terkirim/ })).toBeNull(),
    )
    online.mockRestore()
  })
})
