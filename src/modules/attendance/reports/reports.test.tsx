import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import type {
  AttendanceDailyReport,
  AttendanceDayLeave,
  AttendanceEventsReport,
  AttendanceRecapReport,
  DepartmentList,
  HrClockOutRequest,
  HrClockOutResult,
  WorkLocationList,
} from '@/api/generated/model'
import { ids, problem } from '@/test/fixtures'
import {
  dayLeaveFixture,
  employeeDayDetail,
  hrClockOutEventFixture,
} from '@/test/fixtures/attendance-days'
import {
  dailyRowsFixture,
  eventRowsFixture,
  type ReportFilters,
  recapRowsFixture,
} from '@/test/fixtures/attendance-reports'
import { departmentFixtures, departmentIds } from '@/test/fixtures/departments'
import { dewiAccount, employeeFixtures, employeeIds } from '@/test/fixtures/employees'
import { workLocationFixtures } from '@/test/fixtures/work-locations'
import { setViewportWidth } from '@/test/media'
import { signedInAs } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'

const saveBlob = vi.hoisted(() => vi.fn())
vi.mock('@/lib/download', () => ({ saveBlob }))

/** The data is November 2026 as of 3 December, whatever period the page asks for. */
const TODAY = '2026-12-03'
const NOVEMBER: ReportFilters = { from: '2026-11-01', to: '2026-11-30' }
const df = () => employeeFixtures().get(ids.df) ?? []

function filtersOf(url: URL): ReportFilters {
  const params = url.searchParams
  return {
    ...NOVEMBER,
    departmentId: params.get('departmentId') ?? undefined,
    status: (params.get('status') as ReportFilters['status']) ?? undefined,
    q: params.get('q') ?? undefined,
  }
}

function fakeReportsApi(leaveDays?: ReadonlyMap<string, AttendanceDayLeave>) {
  const asked: URL[] = []
  server.use(
    http.get('/api/v1/attendance/reports/recap', ({ request }) => {
      const url = new URL(request.url)
      asked.push(url)
      return HttpResponse.json<AttendanceRecapReport>({
        data: recapRowsFixture(df(), filtersOf(url), TODAY, undefined, leaveDays),
        nextCursor: null,
      })
    }),
    http.get('/api/v1/attendance/reports/daily', ({ request }) => {
      const url = new URL(request.url)
      asked.push(url)
      return HttpResponse.json<AttendanceDailyReport>({
        data: dailyRowsFixture(df(), filtersOf(url), TODAY, undefined, leaveDays),
        nextCursor: null,
      })
    }),
    http.get('/api/v1/attendance/reports/events', ({ request }) => {
      const url = new URL(request.url)
      asked.push(url)
      return HttpResponse.json<AttendanceEventsReport>({
        data: eventRowsFixture(df(), filtersOf(url), TODAY),
        nextCursor: null,
      })
    }),
    http.get('/api/v1/work-locations', () =>
      HttpResponse.json<WorkLocationList>({
        data: workLocationFixtures().get(ids.df) ?? [],
        nextCursor: null,
      }),
    ),
    http.get('/api/v1/departments', () =>
      HttpResponse.json<DepartmentList>({ data: departmentFixtures().get(ids.df) ?? [] }),
    ),
  )
  return asked
}

describe('attendance reports (ATT-10)', () => {
  it('opens "Laporan" from Absensi and shows the recap as cards on phones', async () => {
    fakeReportsApi()
    const user = userEvent.setup()
    renderRoute('/df/attendance')
    const nav = await screen.findByRole('navigation', { name: 'Bagian absensi' })
    await user.click(within(nav).getByRole('link', { name: 'Laporan' }))

    const cards = await screen.findByRole('list', { name: 'Rekap per pegawai' })
    const siti = within(cards).getByText('Siti Rahma').closest('li')
    expect(siti).not.toBeNull()
    // November: 20 working days, absent on the 4th, incomplete on the 5th, late on the 3rd.
    expect(within(siti as HTMLElement).getByText('19 dari 20')).toBeVisible()
    expect(within(siti as HTMLElement).getByText('12 mnt')).toBeVisible()
    expect(within(siti as HTMLElement).getByText('1 di luar lokasi')).toBeVisible()
    expect(screen.getByRole('button', { name: /^Periode / })).toBeVisible()
  })

  it('filters the recap by department in the desktop toolbar', async () => {
    setViewportWidth(1280)
    const asked = fakeReportsApi()
    const user = userEvent.setup()
    renderRoute('/df/attendance/reports')
    const table = await screen.findByRole('table', { name: 'Rekap per pegawai' })
    expect(within(table).getByText('Andi Wijaya')).toBeVisible()

    await user.selectOptions(screen.getByLabelText('Departemen'), departmentIds.accounting)
    await waitFor(() =>
      expect(within(screen.getByRole('table')).queryByText('Andi Wijaya')).toBeNull(),
    )
    expect(within(screen.getByRole('table')).getByText('Dewi Lestari')).toBeVisible()
    expect(asked.at(-1)?.searchParams.get('departmentId')).toBe(departmentIds.accounting)
  })

  it('counts leave in halves in the recap (ATT-13)', async () => {
    setViewportWidth(1280)
    // Siti: a full day on the 10th, and half a day on the 4th, a day she was absent.
    fakeReportsApi(
      new Map([
        [`${employeeIds.siti}:2026-11-10`, dayLeaveFixture()],
        [`${employeeIds.siti}:2026-11-04`, dayLeaveFixture({ portion: 'second_half' })],
      ]),
    )
    renderRoute('/df/attendance/reports')
    const table = await screen.findByRole('table', { name: 'Rekap per pegawai' })
    const row = within(table).getByText('Siti Rahma').closest('tr') as HTMLElement
    const cells = within(row).getAllByRole('cell')
    const column = (name: string) =>
      within(table)
        .getAllByRole('columnheader')
        .findIndex((header) => header.textContent === name)
    expect(cells[column('Hadir')]).toHaveTextContent('18 dari 18,5')
    expect(cells[column('Tidak hadir')]).toHaveTextContent('0,5')
    expect(cells[column('Cuti')]).toHaveTextContent('1,5')
  })

  it('shows the leave type in daily cards on phones (ATT-13)', async () => {
    const leave = new Map([
      [
        `${employeeIds.siti}:2026-11-10`,
        dayLeaveFixture({ leaveTypeName: 'Cuti sakit', leaveTypeColor: 'red' }),
      ],
      [`${employeeIds.siti}:2026-11-11`, dayLeaveFixture({ portion: 'first_half' })],
    ])
    fakeReportsApi(leave)
    renderRoute('/df/attendance/reports?view=daily&q=Siti')
    const cards = await screen.findByRole('list', { name: 'Absensi harian' })
    const full = within(cards).getByText('Selasa, 10 Nov 2026').closest('li') as HTMLElement
    expect(within(full).getByText('Cuti')).toBeVisible()
    expect(within(full).getByText('Cuti sakit')).toBeVisible()
    const half = within(cards).getByText('Rabu, 11 Nov 2026').closest('li') as HTMLElement
    expect(within(half).getByText('½ cuti')).toBeVisible()
    expect(within(half).getByText('Cuti tahunan · setengah hari (pagi)')).toBeVisible()
  })

  it('gives the leave its own daily column from 1280 px (ATT-13)', async () => {
    setViewportWidth(1280)
    fakeReportsApi(
      new Map([
        [
          `${employeeIds.siti}:2026-11-10`,
          dayLeaveFixture({ leaveTypeName: 'Cuti sakit', leaveTypeColor: 'red' }),
        ],
      ]),
    )
    renderRoute('/df/attendance/reports?view=daily&q=Siti')
    const table = await screen.findByRole('table', { name: 'Absensi harian' })
    const headers = within(table).getAllByRole('columnheader')
    const leaveColumn = headers.findIndex((header) => header.textContent === 'Cuti')
    expect(leaveColumn).toBeGreaterThan(0)
    const row = within(table).getByText('10 Nov 2026').closest('tr') as HTMLElement
    expect(within(row).getAllByRole('cell')[leaveColumn]).toHaveTextContent('Cuti sakit')
  })

  it('asks for a shorter period instead of loading a daily view over 31 days', async () => {
    const asked = fakeReportsApi()
    renderRoute('/df/attendance/reports?view=daily&from=2026-10-01&to=2026-11-30')
    expect(
      await screen.findByText(
        'Tampilan harian dan kejadian paling lama 31 hari. Pilih periode yang lebih pendek.',
      ),
    ).toBeVisible()
    expect(asked).toEqual([])
  })

  it('records the missing clock-out of an incomplete day from the daily view (ATT-11)', async () => {
    fakeReportsApi()
    const sent: HrClockOutRequest[] = []
    server.use(
      http.post(
        '/api/v1/attendance/employees/:id/days/:date/clock-out',
        async ({ request, params }) => {
          const body = (await request.json()) as HrClockOutRequest
          sent.push(body)
          const event = hrClockOutEventFixture(
            String(params.id),
            String(params.date),
            body.time,
            body.reason,
          )
          const detail = employeeDayDetail(
            String(params.id),
            String(params.date),
            TODAY,
            new Map([[`${String(params.id)}:${String(params.date)}`, event]]),
          )
          return HttpResponse.json<HrClockOutResult>({ event, day: detail.day }, { status: 201 })
        },
      ),
    )
    const user = userEvent.setup()
    renderRoute('/df/attendance/reports?view=daily&status=incomplete')
    const list = await screen.findByRole('list', { name: 'Absensi harian' })
    const dewi = within(list).getByText('Dewi Lestari').closest('li') as HTMLElement
    expect(within(dewi).getByText('Tidak lengkap')).toBeVisible()
    await user.click(within(dewi).getByRole('button', { name: 'Catat absen pulang' }))

    const sheet = await screen.findByRole('dialog', { name: 'Catat absen pulang' })
    expect(within(sheet).getByText(/Dewi Lestari, Kamis, 5 Nov 2026/)).toBeVisible()
    await user.type(within(sheet).getByLabelText(/^Jam pulang/), '17:30')
    await user.type(within(sheet).getByLabelText(/^Alasan/), 'Lupa')
    await user.click(within(sheet).getByRole('button', { name: 'Simpan' }))
    expect(await within(sheet).findByText('Alasan paling sedikit 10 karakter.')).toBeVisible()
    expect(sent).toEqual([])

    await user.type(within(sheet).getByLabelText(/^Alasan/), ' absen pulang, dikonfirmasi atasan')
    await user.click(within(sheet).getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]).toEqual({
      time: '17:30',
      reason: 'Lupa absen pulang, dikonfirmasi atasan',
    })
    expect(await screen.findByText('Absen pulang Dewi Lestari sudah dicatat.')).toBeVisible()
  })

  it('shows an invalid time from the API on the time field', async () => {
    fakeReportsApi()
    server.use(
      http.post('/api/v1/attendance/employees/:id/days/:date/clock-out', () =>
        HttpResponse.json(
          {
            type: 'about:blank',
            title: 'Unprocessable',
            status: 422,
            code: 'VALIDATION_FAILED',
            errors: [{ path: 'time', code: 'CLOCK_OUT_TIME_INVALID', message: 'x' }],
          },
          { status: 422, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    )
    const user = userEvent.setup()
    renderRoute('/df/attendance/reports?view=daily&status=incomplete')
    const list = await screen.findByRole('list', { name: 'Absensi harian' })
    const dewi = within(list).getByText('Dewi Lestari').closest('li') as HTMLElement
    await user.click(within(dewi).getByRole('button', { name: 'Catat absen pulang' }))
    const sheet = await screen.findByRole('dialog', { name: 'Catat absen pulang' })
    await user.type(within(sheet).getByLabelText(/^Jam pulang/), '06:00')
    await user.type(within(sheet).getByLabelText(/^Alasan/), 'Lupa absen pulang kemarin')
    await user.click(within(sheet).getByRole('button', { name: 'Simpan' }))
    expect(await within(sheet).findByText(/Jam pulang harus setelah absen masuk/)).toBeVisible()
  })

  it('exports the current view, and explains an export that is too large', async () => {
    fakeReportsApi()
    const exported: URL[] = []
    let tooLarge = false
    server.use(
      http.get('/api/v1/attendance/reports/:view/export', ({ request }) => {
        exported.push(new URL(request.url))
        if (tooLarge) {
          return HttpResponse.json(
            { ...problem(422, 'EXPORT_TOO_LARGE'), rowCount: 123456, maxRows: 100000 },
            { status: 422, headers: { 'Content-Type': 'application/problem+json' } },
          )
        }
        return new HttpResponse('PK', {
          headers: {
            'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition': 'attachment; filename="absensi-harian-DF-2026-12.xlsx"',
          },
        })
      }),
    )
    const user = userEvent.setup()
    renderRoute('/df/attendance/reports?view=daily&status=incomplete')
    await screen.findByRole('list', { name: 'Absensi harian' })
    await user.click(screen.getByRole('button', { name: 'Ekspor' }))
    const sheet = await screen.findByRole('dialog', { name: 'Ekspor laporan' })
    await user.click(within(sheet).getByRole('button', { name: 'Excel (XLSX)' }))
    await waitFor(() => expect(saveBlob).toHaveBeenCalledTimes(1))
    expect(saveBlob.mock.calls[0]?.[1]).toBe('absensi-harian-DF-2026-12.xlsx')
    expect(exported[0]?.pathname).toBe('/api/v1/attendance/reports/daily/export')
    expect(exported[0]?.searchParams.get('format')).toBe('xlsx')
    expect(exported[0]?.searchParams.get('status')).toBe('incomplete')

    tooLarge = true
    await user.click(screen.getByRole('button', { name: 'Ekspor' }))
    await user.click(
      within(await screen.findByRole('dialog', { name: 'Ekspor laporan' })).getByRole('button', {
        name: 'CSV',
      }),
    )
    expect(
      await screen.findByText(
        'Ekspor ini berisi 123.456 baris, lebih dari batas 100.000 baris. Pilih periode yang lebih pendek.',
      ),
    ).toBeVisible()
  })

  it('shows clock events with their places and the HR badge', async () => {
    setViewportWidth(1280)
    fakeReportsApi()
    renderRoute('/df/attendance/reports?view=events')
    const table = await screen.findByRole('table', { name: 'Kejadian absen' })
    expect(
      within(table).getAllByText(
        'Di luar lokasi kerja · 3,1 km dari Kantor Pusat Jakarta · Jl. HR Rasuna Said, Kuningan Timur, Setiabudi, Jakarta Selatan',
      )[0],
    ).toBeVisible()
    expect(within(table).getAllByText('Catatan: Kunjungan ke klien di Kuningan')[0]).toBeVisible()
    expect(within(table).getAllByText(/-6,20000, 106,84000/)[0]).toBeVisible()
  })

  it('hides "Laporan" and the export without their permissions', async () => {
    server.use(signedInAs(dewiAccount))
    renderRoute('/df/attendance/reports')
    expect(
      await screen.findByText('Sepertinya kamu belum punya akses ke halaman ini.', {
        exact: false,
      }),
    ).toBeVisible()
    expect(screen.queryByRole('link', { name: 'Laporan' })).toBeNull()
  })
})
