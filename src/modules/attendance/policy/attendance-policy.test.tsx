import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { describe, expect, it } from 'vitest'
import type {
  AttendancePolicy,
  EmployeeList,
  RecomputeAttendanceDaysAccepted,
  RecomputeAttendanceDaysRequest,
  UpdateAttendancePolicyRequest,
} from '@/api/generated/model'
import { ids, meFixtures } from '@/test/fixtures'
import { policyFixture } from '@/test/fixtures/attendance'
import { employeeFixtures, employeeSummary } from '@/test/fixtures/employees'
import { signedInAs } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'

function fakePolicyApi() {
  const state = { policy: policyFixture(), updates: [] as UpdateAttendancePolicyRequest[] }
  server.use(
    http.get('/api/v1/attendance-policy', () => HttpResponse.json<AttendancePolicy>(state.policy)),
    http.patch('/api/v1/attendance-policy', async ({ request }) => {
      const body = (await request.json()) as UpdateAttendancePolicyRequest
      state.updates.push(body)
      if (body.locationMode === 'enforce') {
        return HttpResponse.json(
          { title: 'x', status: 422, code: 'LOCATION_MODE_NOT_AVAILABLE', detail: 'x' },
          { status: 422, headers: { 'Content-Type': 'application/problem+json' } },
        )
      }
      const { locationMode, ...rest } = body
      state.policy = {
        ...state.policy,
        ...rest,
        ...(locationMode && { locationMode }),
        updatedAt: '2026-12-03T05:00:00Z',
      }
      return HttpResponse.json<AttendancePolicy>(state.policy)
    }),
  )
  return state
}

describe('attendance policy', () => {
  it('shows the policy in sections with help under each field', async () => {
    fakePolicyApi()
    renderRoute('/df/settings/attendance')

    for (const name of ['Lokasi', 'Waktu', 'Offline', 'Privasi']) {
      expect(await screen.findByRole('heading', { level: 2, name })).toBeVisible()
    }
    expect(screen.getByRole('switch', { name: 'Wajib lokasi saat absen' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Kantor' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Lapangan' })).not.toBeChecked()
    expect(screen.getByLabelText(/Batas akurasi GPS/)).toHaveAccessibleDescription(/Akurasi rendah/)
    expect(screen.getByLabelText(/Absen masuk paling cepat/)).toHaveValue(120)
    expect(screen.getByText(/tidak bisa dikembalikan/)).toBeVisible()
  })

  it('sets the correction window and a monthly correction limit (ATT-12)', async () => {
    const api = fakePolicyApi()
    const user = userEvent.setup()
    renderRoute('/df/settings/attendance')

    expect(await screen.findByRole('heading', { level: 2, name: 'Koreksi' })).toBeVisible()
    const window = screen.getByLabelText(/Batas hari koreksi/)
    expect(window).toHaveValue(7)
    await user.clear(window)
    await user.type(window, '14')
    await user.click(screen.getByRole('switch', { name: 'Tanpa batas koreksi per bulan' }))
    const limit = screen.getByLabelText(/Batas koreksi per bulan/)
    await user.clear(limit)
    await user.type(limit, '40')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByText('Isi 1 sampai 31 koreksi.')).toBeVisible()
    await user.clear(limit)
    await user.type(limit, '4')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))

    await waitFor(() => expect(api.updates).toHaveLength(1))
    expect(api.updates[0]).toEqual({ correctionWindowDays: 14, correctionMonthlyLimit: 4 })
  })

  it('saves only what changed, with "Tanpa batas" as null', async () => {
    const api = fakePolicyApi()
    const user = userEvent.setup()
    renderRoute('/df/settings/attendance')

    await user.click(
      await screen.findByRole('switch', { name: 'Catatan wajib untuk absen yang ditandai' }),
    )
    await user.click(screen.getByRole('checkbox', { name: 'Hibrida' }))
    await user.click(screen.getByRole('switch', { name: 'Tanpa batas absen masuk lebih awal' }))
    expect(screen.queryByLabelText(/Absen masuk paling cepat/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Simpan' }))

    await waitFor(() => expect(api.updates).toHaveLength(1))
    expect(api.updates[0]).toEqual({
      noteRequiredWhenFlagged: true,
      flaggedArrangements: ['office', 'hybrid'],
      clockInEarlyMinutes: null,
    })
    expect(await screen.findByText(/Kebijakan absensi sudah disimpan/)).toBeVisible()
  })

  it('warns when the retention gets shorter and checks the ranges', async () => {
    const api = fakePolicyApi()
    const user = userEvent.setup()
    renderRoute('/df/settings/attendance')

    const retention = await screen.findByLabelText(/Simpan data lokasi/)
    await user.clear(retention)
    await user.type(retention, '30')
    expect(screen.getByText(/Masa simpan yang lebih pendek/)).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByText('Isi angka bulat 90–1825.')).toBeVisible()
    expect(api.updates).toHaveLength(0)
  })

  it('turns the clock-out reminder off, or sets its delay (ATT-11)', async () => {
    const api = fakePolicyApi()
    const user = userEvent.setup()
    renderRoute('/df/settings/attendance')

    const reminder = await screen.findByRole('switch', { name: 'Pengingat absen pulang' })
    expect(reminder).toBeChecked()
    const minutes = screen.getByLabelText(/Kirim setelah/)
    expect(minutes).toHaveValue(60)
    await user.clear(minutes)
    await user.type(minutes, '10')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByText('Isi 15 sampai 480 menit.')).toBeVisible()
    await user.clear(minutes)
    await user.type(minutes, '90')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(api.updates).toHaveLength(1))
    expect(api.updates[0]).toEqual({ clockOutReminderMinutes: 90 })

    await user.click(reminder)
    expect(screen.queryByLabelText(/Kirim setelah/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(api.updates).toHaveLength(2))
    expect(api.updates[1]).toEqual({ clockOutReminderMinutes: null })
  })

  it('is read-only without the update permission', async () => {
    fakePolicyApi()
    const admin = meFixtures.companyAdmin
    server.use(
      signedInAs({
        ...admin,
        companies: admin.companies.map((company) => ({
          ...company,
          permissions: company.permissions.filter((code) => code !== 'attendance.policy.update'),
        })),
      }),
    )
    renderRoute('/df/settings/attendance')
    expect(
      await screen.findByText('Kamu bisa melihat kebijakan ini, tapi tidak bisa mengubahnya.'),
    ).toBeVisible()
    expect(screen.getByRole('switch', { name: 'Wajib lokasi saat absen' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Simpan' })).not.toBeInTheDocument()
    expect(within(screen.getByRole('main')).queryByRole('button', { name: 'Simpan' })).toBeNull()
  })

  it('moves the attendance start date and recomputes days for chosen employees', async () => {
    const api = fakePolicyApi()
    const recomputes: RecomputeAttendanceDaysRequest[] = []
    server.use(
      http.post('/api/v1/attendance/days/recompute', async ({ request }) => {
        const body = (await request.json()) as RecomputeAttendanceDaysRequest
        recomputes.push(body)
        return HttpResponse.json<RecomputeAttendanceDaysAccepted>(
          { from: body.from, to: body.to, employeeCount: body.employeeIds?.length ?? 4 },
          { status: 202 },
        )
      }),
      http.get('/api/v1/employees', () =>
        HttpResponse.json<EmployeeList>({
          data: (employeeFixtures().get(ids.df) ?? [])
            .filter((employee) => employee.status === 'active')
            .map(employeeSummary),
          nextCursor: null,
        }),
      ),
    )
    const user = userEvent.setup()
    renderRoute('/df/settings/attendance')

    const section = await screen.findByRole('region', { name: 'Perhitungan' })
    const start = within(section).getByLabelText('Mulai absensi')
    expect(start).toHaveValue('2026-11-02')
    await user.clear(start)
    await user.type(start, '2026-10-01')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(api.updates).toEqual([{ attendanceStartDate: '2026-10-01' }]))

    await user.click(within(section).getByRole('button', { name: 'Hitung ulang absensi' }))
    const sheet = await screen.findByRole('dialog', { name: 'Hitung ulang absensi' })
    const from = within(sheet).getByLabelText(/Dari tanggal/)
    const to = within(sheet).getByLabelText(/Sampai tanggal/)
    await user.clear(from)
    await user.type(from, '2026-01-01')
    await user.clear(to)
    await user.type(to, '2026-06-30')
    await user.click(within(sheet).getByRole('button', { name: 'Hitung ulang' }))
    expect(await within(sheet).findByText('Rentang paling lama 93 hari.')).toBeVisible()

    await user.clear(from)
    await user.type(from, '2026-06-01')
    await user.click(within(sheet).getByText('Pegawai tertentu'))
    await user.click(within(sheet).getByRole('button', { name: 'Pilih pegawai' }))
    const picker = await screen.findByRole('dialog', { name: 'Pegawai yang dihitung ulang' })
    await user.click(await within(picker).findByRole('checkbox', { name: 'Pilih Dewi Lestari' }))
    await user.click(within(picker).getByRole('button', { name: 'Selesai' }))
    const back = await screen.findByRole('dialog', { name: 'Hitung ulang absensi' })
    expect(within(back).getByText(/1 pegawai dipilih: Dewi Lestari/)).toBeVisible()
    await user.click(within(back).getByRole('button', { name: 'Hitung ulang' }))

    await waitFor(() => expect(recomputes).toHaveLength(1))
    expect(recomputes[0]).toEqual({
      from: '2026-06-01',
      to: '2026-06-30',
      employeeIds: ['01938000-0000-7000-8000-0000000040a3'],
    })
    expect(await screen.findByText(/Penghitungan ulang dimulai untuk 1 pegawai/)).toBeVisible()
  })

  it('hides the recompute action without its permission', async () => {
    fakePolicyApi()
    const admin = meFixtures.companyAdmin
    server.use(
      signedInAs({
        ...admin,
        companies: admin.companies.map((company) => ({
          ...company,
          permissions: company.permissions.filter((code) => code !== 'attendance.day.recompute'),
        })),
      }),
    )
    renderRoute('/df/settings/attendance')
    const section = await screen.findByRole('region', { name: 'Perhitungan' })
    expect(within(section).getByLabelText('Mulai absensi')).toBeVisible()
    expect(
      within(section).queryByRole('button', { name: 'Hitung ulang absensi' }),
    ).not.toBeInTheDocument()
  })
})
