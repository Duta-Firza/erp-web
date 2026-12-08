import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AttendanceDayDetail, AttendanceMonth, WorkLocationList } from '@/api/generated/model'
import { ids } from '@/test/fixtures'
import {
  attendanceDayDetailFixture,
  attendanceMonthFixture,
  dayLeaveFixture,
  employeeDayDetail,
  employeeMonth,
  hrClockOutEventFixture,
} from '@/test/fixtures/attendance-days'
import { employeeIds } from '@/test/fixtures/employees'
import { workLocationFixtures } from '@/test/fixtures/work-locations'
import { setViewportWidth } from '@/test/media'
import { problemResponse } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'

// "Today" is 10 December 2026, 10:00 in Jakarta.
const TODAY = '2026-12-10'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-10T03:00:00Z'))
})
afterEach(() => {
  vi.useRealTimers()
})

function fakeMyDays() {
  const asked: (string | null)[] = []
  server.use(
    http.get('/api/v1/me/attendance/days', ({ request }) => {
      const month = new URL(request.url).searchParams.get('month')
      asked.push(month)
      return HttpResponse.json<AttendanceMonth>(attendanceMonthFixture(month ?? '2026-12', TODAY))
    }),
    http.get('/api/v1/me/attendance/days/:date', ({ params }) =>
      HttpResponse.json<AttendanceDayDetail>(
        attendanceDayDetailFixture(String(params.date), TODAY),
      ),
    ),
    http.get('/api/v1/work-locations', () =>
      HttpResponse.json<WorkLocationList>({
        data: workLocationFixtures().get(ids.df) ?? [],
        nextCursor: null,
      }),
    ),
  )
  return asked
}

describe('My attendance', () => {
  it('shows the month summary and a Monday-first calendar with statuses', async () => {
    fakeMyDays()
    renderRoute('/df/attendance')

    const summary = await screen.findByRole('list', { name: 'Ringkasan bulan ini' })
    expect(within(summary).getByText('Hadir').nextSibling).toHaveTextContent('7 hari')
    expect(within(summary).getByText('Terlambat').parentElement).toHaveTextContent('Total 12 mnt')
    expect(within(summary).getByText('Tidak hadir').nextSibling).toHaveTextContent('1 hari')
    const calendar = screen.getByRole('list', { name: 'Kalender Desember 2026' })
    // 1 December 2026 is a Tuesday: one empty cell before it.
    expect(calendar.querySelectorAll('li')[0]).toBeEmptyDOMElement()
    expect(within(calendar).getAllByRole('listitem')[0]).toHaveTextContent(/^1/)
    expect(
      within(calendar).getByRole('button', { name: /^Kamis, 3 Des 2026, Hadir$/ }),
    ).toBeVisible()
    expect(
      within(calendar).getByRole('button', {
        name: /^Kamis, 10 Des 2026, Sedang bekerja, hari ini$/,
      }),
    ).toBeVisible()
    expect(
      within(calendar).getByRole('button', {
        name: /^Jumat, 25 Des 2026, Libur: Hari Raya Natal$/,
      }),
    ).toBeVisible()
    expect(screen.getByRole('list', { name: 'Keterangan warna' })).toHaveTextContent(
      'Tidak lengkap',
    )
  })

  it('opens a day with an outside event and its note in a bottom sheet', async () => {
    fakeMyDays()
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderRoute('/df/attendance')

    await user.click(await screen.findByRole('button', { name: /^Rabu, 2 Des 2026, Hadir$/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Rabu, 2 Des 2026' })
    expect(await within(sheet).findByText('Jadwal 08:00–17:00')).toBeVisible()
    expect(
      within(sheet).getByText('Di luar lokasi kerja · 3,1 km dari Kantor Pusat Jakarta'),
    ).toBeVisible()
    expect(within(sheet).getByText('Catatan: Kunjungan ke klien di Kuningan')).toBeVisible()
    // ATT-05: the address under the place label, with the provider's attribution.
    expect(
      within(sheet).getByText('Jl. HR Rasuna Said, Kuningan Timur, Setiabudi, Jakarta Selatan'),
    ).toBeVisible()
    expect(
      within(sheet).getByText('Powered by Geoapify · © OpenStreetMap contributors'),
    ).toBeVisible()
    expect(within(sheet).getByText('Di luar lokasi')).toBeVisible()
    expect(within(sheet).getByText('Jam kerja').nextSibling).toHaveTextContent('8 j 7 m')
  })

  it('lists the days so far, newest first, with timing badges, and remembers the choice', async () => {
    fakeMyDays()
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderRoute('/df/attendance')

    await user.click(await screen.findByText('Daftar'))
    const list = screen.getByRole('list', { name: 'Daftar hari' })
    const rows = within(list).getAllByRole('button')
    expect(rows).toHaveLength(10)
    expect(rows[0]).toHaveTextContent('Kamis, 10 Des 2026')
    expect(rows[7]).toHaveTextContent('Terlambat 12 mnt')
    expect(window.localStorage.getItem('erp.attendance.view')).toBe('list')
  })

  it('moves between months and stops at the current month', async () => {
    const asked = fakeMyDays()
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const { router } = renderRoute('/df/attendance')

    await screen.findByRole('list', { name: 'Kalender Desember 2026' })
    expect(screen.getByRole('button', { name: 'Bulan berikutnya' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Bulan sebelumnya' }))
    await waitFor(() => expect(router.state.location.search).toEqual({ month: '2026-11' }))
    expect(await screen.findByRole('list', { name: 'Kalender November 2026' })).toBeVisible()
    expect(asked).toContain('2026-11')
  })

  it('shows a side panel from 768 px', async () => {
    fakeMyDays()
    setViewportWidth(1280)
    renderRoute(`/df/attendance?day=2026-12-03`)
    const panel = await screen.findByRole('complementary', { name: 'Detail hari' })
    expect(within(panel).getByRole('heading', { name: 'Kamis, 3 Des 2026' })).toBeVisible()
    expect(await within(panel).findByText('Terlambat 12 mnt')).toBeVisible()
  })

  it('shows a clock-out recorded by HR with its reason (ATT-11)', async () => {
    fakeMyDays()
    const event = hrClockOutEventFixture(
      employeeIds.dewi,
      '2026-11-05',
      '17:30',
      'Lupa absen pulang, dikonfirmasi atasan',
    )
    server.use(
      http.get('/api/v1/me/attendance/days/:date', ({ params }) =>
        HttpResponse.json<AttendanceDayDetail>(
          employeeDayDetail(
            employeeIds.dewi,
            String(params.date),
            TODAY,
            new Map([[`${employeeIds.dewi}:2026-11-05`, event]]),
          ),
        ),
      ),
    )
    setViewportWidth(1280)
    renderRoute('/df/attendance?month=2026-11&day=2026-11-05')
    const panel = await screen.findByRole('complementary', { name: 'Detail hari' })
    const events = await within(panel).findByRole('region', { name: 'Absen pada hari ini' })
    const hr = within(events).getAllByRole('listitem')[1] as HTMLElement
    expect(within(hr).getByText('Dicatat oleh HR')).toBeVisible()
    expect(within(hr).getByText('Alasan: Lupa absen pulang, dikonfirmasi atasan')).toBeVisible()
    expect(within(hr).queryByText('Tanpa lokasi')).toBeNull()
    expect(within(panel).getByText('Hadir')).toBeVisible()
  })

  it('shows approved leave: the Cuti tile in halves, dots, the half marker and the detail (ATT-13)', async () => {
    fakeMyDays()
    const leaveDays = new Map([
      // A full day on which Dewi still clocked in and out.
      [`${employeeIds.dewi}:2026-12-08`, dayLeaveFixture()],
      [`${employeeIds.dewi}:2026-12-09`, dayLeaveFixture({ portion: 'first_half' })],
      // To come: built from the approved leave.
      [`${employeeIds.dewi}:2026-12-14`, dayLeaveFixture()],
    ])
    server.use(
      http.get('/api/v1/me/attendance/days', () =>
        HttpResponse.json<AttendanceMonth>(
          employeeMonth(employeeIds.dewi, '2026-12', TODAY, new Map(), leaveDays),
        ),
      ),
      http.get('/api/v1/me/attendance/days/:date', ({ params }) =>
        HttpResponse.json<AttendanceDayDetail>(
          employeeDayDetail(employeeIds.dewi, String(params.date), TODAY, new Map(), leaveDays),
        ),
      ),
    )
    setViewportWidth(1280)
    renderRoute('/df/attendance?day=2026-12-08')

    const summary = await screen.findByRole('list', { name: 'Ringkasan bulan ini' })
    expect(within(summary).getByText('Cuti').nextSibling).toHaveTextContent('1,5 hari')
    const calendar = screen.getByRole('list', { name: 'Kalender Desember 2026' })
    expect(
      within(calendar).getByRole('button', { name: /^Selasa, 8 Des 2026, Cuti, Cuti tahunan$/ }),
    ).toBeVisible()
    expect(
      within(calendar).getByRole('button', {
        name: /^Rabu, 9 Des 2026, Hadir, Cuti tahunan · setengah hari \(pagi\)$/,
      }),
    ).toBeVisible()
    expect(
      within(calendar).getByRole('button', { name: /^Senin, 14 Des 2026, Cuti, Cuti tahunan$/ }),
    ).toBeVisible()
    const legend = screen.getByRole('list', { name: 'Keterangan warna' })
    expect(within(legend).getByText('Cuti')).toBeVisible()
    expect(within(legend).getByText('½ cuti')).toBeVisible()

    const panel = await screen.findByRole('complementary', { name: 'Detail hari' })
    const leave = await within(panel).findByRole('region', { name: 'Cuti' })
    expect(within(leave).getByText('Cuti tahunan')).toBeVisible()
    expect(
      within(leave).getByText(
        'Kamu absen pada hari cuti. Kalau kamu bekerja hari itu, ajukan pembatalan cuti.',
      ),
    ).toBeVisible()
    expect(within(leave).getByRole('link', { name: 'Lihat pengajuan cuti' })).toHaveAttribute(
      'href',
      '/df/leave/requests/01938000-0000-7000-8000-00000000b201',
    )
  })

  it('tells a member without an employment that they are not an employee here', async () => {
    server.use(
      http.get('/api/v1/me/attendance/days', () => problemResponse(403, 'NOT_AN_EMPLOYEE')),
    )
    renderRoute('/df/attendance')
    expect(
      await screen.findByText('Kamu belum terdaftar sebagai pegawai di perusahaan ini.'),
    ).toBeVisible()
  })
})
